// The season week by week in GET /v1/boards (`history`, docs/api.md): the viewer's own series even
// while they share nothing, another member's only while they are on the score board, and none of a
// member who stepped back; the viewer's bests are theirs alone.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { HistoryView } from '../scoring/index.js';
import { harness } from './support/harness.js';
import { memberIdOf, putSharing } from './support/actions.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { answerDry, getJson, joinsNow, seasonGroup, setClock } from './support/season.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const ALL_ON = Object.freeze({ checkIns: true, dryDays: true, tellOnCheckIn: true });

describe('history in GET /v1/boards', () => {
  it('holds the viewer always, others only on the score board, and nobody who stepped back', async () => {
    const h = await harness(db, { tuning: { writeBurst: 20 } });
    setClock(h, '2027-01-05T08:00:00Z');
    const { sam } = await seasonGroup(h);
    const bob = await joinsNow(h, sam, 'Bob');
    const ana = await joinsNow(h, sam, 'Ana');
    expect((await answerDry(h, bob, '2027-01-05')).statusCode).toBe(200);
    await putSharing(h, ana, { ...ALL_ON, dryDays: false });
    await putSharing(h, bob, { ...ALL_ON, steppedBack: true });
    const ids = { sam: await memberIdOf(h, sam), bob: await memberIdOf(h, bob), ana: await memberIdOf(h, ana) };
    const seenBy = async (who: typeof sam) =>
      (await getJson<{ history: HistoryView }>(h, who, '/v1/boards')).history.people.map((person) => person.memberId);
    expect(await seenBy(sam)).toEqual([ids.sam]);
    expect(await seenBy(ana)).toEqual([ids.sam, ids.ana]);
    const own = await getJson<{ history: HistoryView }>(h, bob, '/v1/boards');
    expect(own.history.people.map((person) => [person.memberId, person.you])).toEqual([
      [ids.sam, false],
      [ids.bob, true],
    ]);
    expect(own.history.people[1]?.weeks).toMatchObject([{ week: 2, score: 1, total: 1, dryDays: 1 }]);
    expect(own.history.bests).toEqual({ weekScore: 1, sessionsInAWeek: 0, dryStreak: 1 });
    expect(own.history.weeks.map((week) => week.number)).toEqual([1, 2]);
  });
});
