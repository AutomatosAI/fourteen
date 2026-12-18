// "Training now: Tom" on Today (PRD-004 US-413): the others only, from a read of this half hour; an
// older server's answer, or one that cannot be read, is nobody; the part of the day "I'm in" for
// today plans; and the push and the switches that go with it.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { saveNotifications } from '../../push/api';
import { NotificationsSchema } from '../../push/schemas';
import { tapTarget } from '../../push/tap';
import { fakeServer, refused } from '../../onboarding/__tests__/fake-server';
import { saveSharing, saveTellOnStart } from '../../sharing/api';
import { SharingSchema } from '../../sharing/schemas';
import { everyDayCardsOf } from '../../today/every-day-cards';
import { TodaySchema } from '../../today/schemas';
import { todayBody } from '../../today/__tests__/fixtures';
import { partNow, READ_FRESH_MS, trainingNowOf, trainingNowWords } from '../now';

const TOM = { memberId: 'm-tom', displayName: 'Tom', you: false };
const BOB = { memberId: 'm-bob', displayName: 'Bob', you: false };
const ME = { memberId: 'm-me', displayName: 'Sam', you: true };
const today = (trainingNow?: unknown) => TodaySchema.parse({ ...todayBody(), trainingNow });
const at = (hour: number) => new Date(2027, 0, 17, hour, 0).getTime();

describe('who is training now', () => {
  it('is the others, named in one line', () => {
    const members = trainingNowOf({ today: today([TOM, ME, BOB]), nowMs: at(9), readAtMs: at(9) });
    expect(members).toEqual([TOM, BOB]);
    expect(trainingNowWords(members)).toBe('Training now: Tom and Bob');
  });

  it('is nobody from an older server, or an answer that cannot be read', () => {
    expect(today().trainingNow).toEqual([]);
    expect(today('Tom').trainingNow).toEqual([]);
  });

  it('is nobody from a read older than half an hour, or of another day', () => {
    const read = today([TOM]);
    const late = at(9) + READ_FRESH_MS + 1;
    expect(trainingNowOf({ today: read, nowMs: late, readAtMs: at(9) })).toEqual([]);
    const midnight = new Date(2027, 0, 18, 0, 5).getTime();
    expect(trainingNowOf({ today: read, nowMs: midnight, readAtMs: midnight - 600_000 })).toEqual(
      [],
    );
  });

  it('shows beside "Training tomorrow?", and alone when the card has nothing to ask', () => {
    const evening = everyDayCardsOf({ today: today([TOM]), nowMs: at(18), readAtMs: at(18) });
    expect(evening).toMatchObject({ day: { day: 'tomorrow' }, trainingNow: [TOM] });
    const days = todayBody().week!.days.map((day) => ({ ...day, session: true }));
    const trained = TodaySchema.parse({
      ...todayBody(),
      week: { ...todayBody().week!, days },
      trainingNow: [TOM],
    });
    const morning = everyDayCardsOf({ today: trained, nowMs: at(9), readAtMs: at(9) });
    expect(morning).toMatchObject({ day: null, trainingNow: [TOM] });
  });

  it('offers "I’m in" for today in one tap where the card asks about tomorrow', () => {
    const card = readFileSync(join(__dirname, '..', '..', 'plans', 'TrainingCard.tsx'), 'utf8');
    expect(card).toContain('usePlanChange(today.date)');
    expect(card).toContain('run({ part: partNow(now), type: null })');
    expect(card).toContain("if (day.day === 'today' || checkedInToday(today))");
  });

  it('plans for the part of the day it is', () => {
    expect([at(7), at(12), at(14), at(15), at(21)].map(partNow)).toEqual([
      'morning',
      'midday',
      'midday',
      'evening',
      'evening',
    ]);
  });
});

describe('the push', () => {
  it('opens Today, for a group the person is in', () => {
    const push = { kind: 'training_now', groupId: 'g-1' };
    expect(tapTarget(push, 'g-1')).toEqual({ kind: 'today' });
    expect(tapTarget(push, 'g-2')).toEqual({ kind: 'nowhere' });
  });

  it('has its switch only where the server names it, and is sent only then', async () => {
    const older = { friendsCheckIns: true, quietHours: null, muted: false };
    expect(NotificationsSchema.parse(older).friendsTrainingNow).toBeUndefined();
    const server = fakeServer({ 'PUT /v1/me/notifications': { status: 200, body: older } });
    await saveNotifications(server.client, NotificationsSchema.parse(older));
    await saveNotifications(server.client, { ...older, friendsTrainingNow: false });
    expect(server.bodies()).toEqual([older, { ...older, friendsTrainingNow: false }]);
  });
});

describe('"Tell the group when I start a workout"', () => {
  const switches = { checkIns: true, dryDays: true, tellOnCheckIn: false };

  it('is sent on its own change only, never by another switch', async () => {
    const answer = { ...switches, tellOnStart: true };
    const server = fakeServer({ 'PUT /v1/me/sharing': { status: 200, body: answer } });
    expect(await saveTellOnStart(server.client, switches, true)).toEqual(answer);
    await saveSharing(server.client, answer);
    expect(server.bodies()).toEqual([answer, switches]);
  });

  it('is not there from an older server, and its refusal asks for the wording', async () => {
    expect(SharingSchema.parse(switches).tellOnStart).toBeUndefined();
    const server = fakeServer({ 'PUT /v1/me/sharing': refused(403, 'more_consent_required') });
    await expect(saveTellOnStart(server.client, switches, true)).rejects.toMatchObject({
      code: 'more_consent_required',
    });
  });
});
