// What the group sees (docs/api.md GET and PUT /v1/me/sharing): the round trip sends all three
// switches and keeps what the server answers; the previews say what a friend sees, or nothing; the
// score board line shows while either of the first two is off.

import { describe, expect, it } from 'vitest';

import { fakeServer, refused } from '../../onboarding/__tests__/fake-server';
import { readSharing, saveSharing } from '../api';
import { checkInPreview, dryDaysPreview, scoreBoardNote } from '../preview';
import { SharingSchema } from '../schemas';
import { SHARING_COPY } from '../strings';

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
