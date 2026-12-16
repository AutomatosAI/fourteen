// What the group sees (docs/api.md GET and PUT /v1/me/sharing): the round trip sends all three
// switches and keeps what the server answers; the previews say what a friend sees, or nothing; the
// score board line shows while either of the first two is off.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { fakeServer, refused } from '../../onboarding/__tests__/fake-server';
import { readSharing, saveSharing } from '../api';
import { checkInPreview, dryDaysPreview, scoreBoardNote } from '../preview';
import { SharingSchema, seenSwitches, sharingBody } from '../schemas';
import { stepBackOffered, stepBackSummary, withSteppedBack } from '../step-back';
import { SHARING_COPY, STEP_BACK_COPY } from '../strings';

const ALL_ON = { checkIns: true, dryDays: true, tellOnCheckIn: true };

describe('the sharing round trip', () => {
  it('reads the three switches', async () => {
    const server = fakeServer({ 'GET /v1/me/sharing': { status: 200, body: ALL_ON } });
    expect(await readSharing(server.client)).toEqual(ALL_ON);
  });

  it('sends all three and keeps what the server answered', async () => {
    const kept = { checkIns: false, dryDays: true, tellOnCheckIn: false };
    const server = fakeServer({ 'PUT /v1/me/sharing': { status: 200, body: kept } });
    const answer = await saveSharing(server.client, kept);
    expect(server.bodies()).toEqual([kept]);
    expect(answer).toEqual(kept);
  });

  it('refuses an answer that is not the shape, and passes on no_group', async () => {
    expect(SharingSchema.safeParse({ checkIns: true, dryDays: true }).success).toBe(false);
    const server = fakeServer({ 'GET /v1/me/sharing': refused(404, 'no_group') });
    await expect(readSharing(server.client)).rejects.toMatchObject({ code: 'no_group' });
  });
});

describe('what a friend sees', () => {
  const input = { name: 'Tom', seasonDays: 12 };

  it('shows the check-in line while Check-ins is on, and nothing while it is off', () => {
    expect(checkInPreview(true, input)).toBe('Tom checked in: a run, 45 min.');
    expect(checkInPreview(false, input)).toBe(SHARING_COPY.notShared);
  });

  it('shows the dry days with the person’s own count while Dry days is on', () => {
    expect(dryDaysPreview(true, input)).toBe('Tom: 12 dry days so far.');
    expect(dryDaysPreview(true, { name: 'Tom', seasonDays: 1 })).toBe('Tom: 1 dry day so far.');
    expect(dryDaysPreview(false, input)).toBe(SHARING_COPY.notShared);
  });

  it('names the person "You" until their name is read', () => {
    expect(checkInPreview(true, { name: null, seasonDays: null })).toBe(
      'You checked in: a run, 45 min.',
    );
  });

  it('says the person is off the score board while either switch is off', () => {
    expect(scoreBoardNote(true, true)).toBeNull();
    for (const [checkIns, dryDays] of [
      [false, true],
      [true, false],
      [false, false],
    ] as const) {
      expect(scoreBoardNote(checkIns, dryDays)).toBe(
        'While this is off you’re off the score board and can’t hold the crown.',
      );
    }
  });
});

describe('Step back and the shared percent in the switches (US-302, US-303)', () => {
  it('reads steppedBack and weight from a new server, and an older answer without them', () => {
    const read = SharingSchema.parse({ ...ALL_ON, steppedBack: true, weight: { counts: -1.6 } });
    expect(read.steppedBack).toBe(true);
    expect(read.weight).toEqual({ counts: -1.6 });
    const old = SharingSchema.parse(ALL_ON);
    expect(old.steppedBack).toBeUndefined();
    expect(old.weight).toBeUndefined();
    expect(stepBackOffered(old)).toBe(false);
    expect(stepBackOffered(read)).toBe(true);
    expect(stepBackOffered(undefined)).toBe(false);
  });

  it('never sends the weight back, and sends steppedBack only to a server that named it', async () => {
    const server = fakeServer({ 'PUT /v1/me/sharing': { status: 200, body: ALL_ON } });
    await saveSharing(server.client, { ...ALL_ON, steppedBack: true, weight: { counts: -1.6 } });
    await saveSharing(server.client, { ...ALL_ON, weight: null });
    expect(server.bodies()).toEqual([{ ...ALL_ON, steppedBack: true }, ALL_ON]);
    expect(sharingBody({ ...ALL_ON, steppedBack: false })).toEqual({
      ...ALL_ON,
      steppedBack: false,
    });
  });

  it('turning Step back on or off keeps every other switch as the person left it', () => {
    const mine = { checkIns: false, dryDays: true, tellOnCheckIn: false, steppedBack: false };
    expect(withSteppedBack(mine, true)).toEqual({ ...mine, steppedBack: true });
    expect(withSteppedBack(withSteppedBack(mine, true), false)).toEqual(mine);
  });

  it('the previews and the score board line tell the truth while stepped back', () => {
    const back = seenSwitches({ ...ALL_ON, steppedBack: true });
    expect(back.checkIns).toBe(false);
    expect(back.dryDays).toBe(false);
    expect(checkInPreview(back.checkIns, { name: 'Tom', seasonDays: 3 })).toBe(
      SHARING_COPY.notShared,
    );
    expect(seenSwitches({ ...ALL_ON, steppedBack: false })).toEqual({
      ...ALL_ON,
      steppedBack: false,
    });
  });

  it('the row says what it does, the words from the PRD, and that it is on', () => {
    expect(stepBackSummary({ ...ALL_ON, steppedBack: false })).toBe(
      'Off the boards, still in the chat. Nobody is told.',
    );
    expect(stepBackSummary({ ...ALL_ON, steppedBack: true })).toBe(STEP_BACK_COPY.rowOn);
    expect(STEP_BACK_COPY.boardsTitle).toBe('You’ve stepped back');
    expect(STEP_BACK_COPY.comeBack).toBe('Come back');
  });

  it('Settings, Boards and What the group sees draw it, and a refused change goes back', () => {
    const read = (file: string) => readFileSync(path.resolve(__dirname, '../..', file), 'utf8');
    expect(read('settings/DataRows.tsx')).toContain('<StepBackRow />');
    expect(read('boards/BoardsScreen.tsx')).toContain('<SteppedBackCard />');
    expect(read('sharing/SharingScreen.tsx')).toContain('seenSwitches(sharing)');
    const hook = read('sharing/use-sharing.ts');
    expect(hook).toContain('queryClient.setQueryData(key, next)');
    expect(hook).toContain('queryClient.setQueryData(key, context.before)');
  });
});
