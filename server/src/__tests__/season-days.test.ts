// A season's days when a season can start any day (PRD-002 US-201): a group started today works
// the same day; a warm-up runs to 31 December and January then starts at nothing; the day a
// season ends is answered the morning after only while no other season has begun; the crown and
// the round-up of two seasons that share a calendar week; and Me's month, the boards and the 18:00
// push reading the current season only.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { BoardsView, DayView, TodayView } from '../scoring/index.js';
import { putToken, pushedTo, tokenFor } from './support/actions.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import type { Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { answerDry, CHECK_IN, checkIn, getJson, joinsNow, seasonGroup, setClock } from './support/season.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

/** The warm-up the group runs until January, made to end sooner: the days after it are in no season. */
const endWarmUpOn = (endsOn: string) => db.query('UPDATE seasons SET ends_on = $1 WHERE warm_up', [endsOn]);

const trains = (h: Harness, who: Someone, day: string) => checkIn(h, who, { ...CHECK_IN, startedAt: `${day}T07:00:00Z` });

async function lines(type: string): Promise<Array<{ week_monday: string; data: { week?: number } }>> {
  const result = await db.query('SELECT week_monday::text AS week_monday, data FROM chat_events WHERE type = $1 ORDER BY week_monday', [type]);
  return result.rows as Array<{ week_monday: string; data: { week?: number } }>;
}

describe('a group started today', () => {
  it('takes the dry question and a check-in, and has a week and boards, the same day', async () => {
    const h = await harness(db, { tuning: { personBurst: 100 } });
    const { sam } = await seasonGroup(h, 'Europe/Lisbon', { startsOn: '2026-12-13', endsOn: '2027-01-09' });
    expect((await answerDry(h, sam, '2026-12-13')).statusCode).toBe(200);
    expect((await trains(h, sam, '2026-12-13')).statusCode).toBe(201);
    const today = await getJson<TodayView>(h, sam, '/v1/today');
    expect(today).toMatchObject({
      date: '2026-12-13',
      season: { state: 'running', startsOn: '2026-12-13', endsOn: '2027-01-09' },
      dry: { today: { answer: 'dry' }, yesterday: null, seasonDays: 1 },
      week: { number: 1, sessions: { done: 1 } },
    });
    const boards = await getJson<BoardsView>(h, sam, '/v1/boards');
    expect(boards.week).toEqual({ number: 1, startsOn: '2026-12-13', endsOn: '2026-12-13', final: false });
    expect(boards.people[0]?.season).toMatchObject({ sessions: 1, dryDays: 1 });
  });
});

describe('a warm-up, then January', () => {
  it('starts January at nothing, with no one having done anything, whatever was done in the warm-up', async () => {
    const h = await harness(db, { tuning: { personBurst: 100 } });
    const { sam } = await seasonGroup(h);
    const ana = await joinsNow(h, sam, 'Ana');
    for (const day of ['2026-12-29', '2026-12-30', '2026-12-31']) {
      setClock(h, `${day}T20:00:00Z`);
      await answerDry(h, ana, day);
      await trains(h, ana, day);
    }
    expect((await getJson<TodayView>(h, ana, '/v1/today')).dry.seasonDays).toBe(3);
    setClock(h, '2027-01-01T09:00:00Z');
    const today = await getJson<TodayView>(h, ana, '/v1/today');
    expect(today).toMatchObject({
      date: '2027-01-01',
      season: { state: 'running', startsOn: '2027-01-01', endsOn: '2027-01-31' },
      dry: { today: { answer: null }, yesterday: null, seasonDays: 0 },
      week: { number: 1, score: 0, sessions: { done: 0 } },
      group: { sessions: { done: 0 }, dryDays: { done: 0 } },
    });
    expect(today.dry.streak.days).toBe(0);
    const boards = await getJson<BoardsView>(h, ana, '/v1/boards');
    expect(boards.season).toMatchObject({ startsOn: '2027-01-01', weeksSoFar: 1 });
    expect(boards.crowns).toEqual([]);
    expect(boards.people.map((person) => person.season)).toEqual([
      { score: 0, sessions: 0, dryDays: 0 },
      { score: 0, sessions: 0, dryDays: 0 },
    ]);
    const { days } = await getJson<{ days: DayView[] }>(h, ana, '/v1/me/days?from=2026-12-01&to=2027-01-02');
    expect(days.map((day) => day.date)).toEqual(['2027-01-01', '2027-01-02']);
  });

  it("closes the warm-up's last day once January has begun, and keeps the day before the warm-up shut", async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h);
    expect(errorOf(await answerDry(h, sam, '2026-12-12')).code).toBe('not_in_season');
    setClock(h, '2027-01-01T09:00:00Z');
    expect(errorOf(await answerDry(h, sam, '2026-12-31')).code).toBe('day_closed');
    expect(errorOf(await trains(h, sam, '2026-12-31')).code).toBe('day_closed');
    expect((await answerDry(h, sam, '2027-01-01')).statusCode).toBe(200);
  });

  it('crowns the warm-up’s last week and January’s first, which share a calendar week, each once', async () => {
    const h = await harness(db, { tuning: { personBurst: 100 } });
    const { sam } = await seasonGroup(h);
    const ana = await joinsNow(h, sam, 'Ana');
    setClock(h, '2026-12-29T20:00:00Z');
    await trains(h, sam, '2026-12-29');
    setClock(h, '2026-12-31T19:30:00Z');
    await h.roundUps();
    expect((await lines('round_up')).map((line) => line.week_monday)).toEqual(['2026-12-28']);
    setClock(h, '2027-01-01T12:00:00Z');
    await h.roundUps();
    expect((await lines('crown')).map((line) => [line.week_monday, line.data.week])).toEqual([['2026-12-28', 4]]);
    setClock(h, '2027-01-02T20:00:00Z');
    await trains(h, ana, '2027-01-02');
    setClock(h, '2027-01-03T19:30:00Z');
    await h.roundUps();
    expect((await lines('round_up')).map((line) => line.week_monday)).toEqual(['2026-12-28', '2027-01-01']);
    setClock(h, '2027-01-04T12:00:00Z');
    await h.roundUps();
    await h.roundUps();
    const crowns = await lines('crown');
    expect(crowns.map((line) => [line.week_monday, line.data.week])).toEqual([
      ['2026-12-28', 4],
      ['2027-01-01', 1],
    ]);
    const boards = await getJson<BoardsView>(h, sam, '/v1/boards');
    expect(boards.crowns).toEqual([{ week: 1, holders: [expect.any(String) as string], score: 1 }]);
  });
});

describe('the day a season ends', () => {
  it('is answered the morning after while the next season has not begun', async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h);
    await endWarmUpOn('2026-12-26');
    setClock(h, '2026-12-27T10:00:00Z');
    expect((await answerDry(h, sam, '2026-12-26')).statusCode).toBe(200);
    expect((await trains(h, sam, '2026-12-26')).statusCode).toBe(201);
    expect(errorOf(await answerDry(h, sam, '2026-12-27')).code).toBe('not_in_season');
    const today = await getJson<TodayView>(h, sam, '/v1/today');
    expect(today.season).toMatchObject({ state: 'before', startsOn: '2027-01-01' });
    expect(today.dry.yesterday).toMatchObject({ date: '2026-12-26', answer: 'dry', open: true });
    setClock(h, '2026-12-27T12:00:00Z');
    expect(errorOf(await answerDry(h, sam, '2026-12-26')).code).toBe('day_closed');
  });
});

describe('the 18:00 push', () => {
  it('goes on a warm-up day, and only where a friend has trained', async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h);
    const bob = await joinsNow(h, sam, 'Bob');
    for (const [who, name] of [[sam, 'sam'], [bob, 'bob']] as const) expect((await putToken(h, who, tokenFor(name))).statusCode).toBe(204);
    setClock(h, '2026-12-20T17:00:00Z');
    await trains(h, sam, '2026-12-20');
    // The week's challenge, due since the morning, is set and told by these jobs, not by 18:00's.
    await h.jobs();
    await h.idle();
    const before = pushedTo(h, tokenFor('bob')).length;
    setClock(h, '2026-12-20T18:00:00Z');
    await h.jobs();
    await h.idle();
    expect(pushedTo(h, tokenFor('bob'))).toHaveLength(before + 1);
    setClock(h, '2026-12-22T17:00:00Z');
    await h.jobs();
    await h.idle();
    const quiet = pushedTo(h, tokenFor('bob')).length;
    setClock(h, '2026-12-22T18:00:00Z');
    await h.jobs();
    await h.idle();
    expect(pushedTo(h, tokenFor('bob'))).toHaveLength(quiet);
  });
});

describe('a day between two seasons', () => {
  it('is in no season until the jobs run, and then in a warm-up that takes a check-in', async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h);
    await endWarmUpOn('2026-12-26');
    setClock(h, '2026-12-27T10:00:00Z');
    expect(errorOf(await trains(h, sam, '2026-12-27')).code).toBe('not_in_season');
    await h.jobs();
    expect((await trains(h, sam, '2026-12-27')).statusCode).toBe(201);
  });
});
