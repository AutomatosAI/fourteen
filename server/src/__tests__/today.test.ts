// GET /v1/today, GET /v1/me/days and GET /v1/boards through the routes: the answers the scoring
// works out from what people answered, other members by memberId only, and the range of a
// person's days checked.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { BoardsView, DayView, TodayView } from '../scoring/index.js';
import { errorOf, harness } from './support/harness.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { answerDry, CHECK_IN, checkIn, getJson, joinsNow, seasonGroup, setClock } from './support/season.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

describe('GET /v1/today', () => {
  it("answers the person's week, their dry question and the group's, with nobody's id", async () => {
    const h = await harness(db, { tuning: { personBurst: 100 } });
    const { sam } = await seasonGroup(h);
    setClock(h, '2027-01-11T08:00:00Z');
    const ana = await joinsNow(h, sam, 'Ana');
    for (const day of ['11', '12', '13']) {
      setClock(h, `2027-01-${day}T21:30:00Z`);
      await answerDry(h, sam, `2027-01-${day}`);
      await checkIn(h, sam, { ...CHECK_IN, startedAt: `2027-01-${day}T07:00:00Z` });
    }
    setClock(h, '2027-01-14T09:00:00Z');
    const today = await getJson<TodayView>(h, sam, '/v1/today');
    expect(today).toMatchObject({
      date: '2027-01-14',
      season: { state: 'running', startsOn: '2027-01-01', endsOn: '2027-01-31' },
      dry: { doing: true, today: { answer: null }, yesterday: { date: '2027-01-13', answer: 'dry', open: true }, seasonDays: 3 },
      week: { number: 3, score: 8, outOf: 14, sessions: { done: 3, target: 3, met: true } },
      group: { people: 2, sessions: { done: 3, target: 26 }, dryDays: { done: 3, target: 62 } },
    });
    expect(today.dry.streak).toEqual({ days: 3, state: 'running' });
    expect(today.group.trainedToday.map((row) => [row.displayName, row.you, row.trained])).toEqual([
      ['Sam', true, false],
      ['Ana', false, false],
    ]);
    const raw = (await h.request({ method: 'GET', url: '/v1/today', headers: ana.headers })).payload;
    expect(raw).not.toContain(sam.id);
    expect(raw).not.toContain(ana.id);
  });
});

describe("the week's sessions", () => {
  it("say where each came from, and a day with none says null; the field an older app reads is as it was", async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h);
    setClock(h, '2027-01-12T10:00:00Z');
    await checkIn(h, sam, { ...CHECK_IN, startedAt: '2027-01-11T07:00:00Z', source: 'health' });
    await checkIn(h, sam, { ...CHECK_IN, startedAt: '2027-01-12T07:00:00Z', source: 'manual' });
    const { week } = await getJson<TodayView>(h, sam, '/v1/today');
    expect(week?.days.slice(0, 3)).toEqual([
      { date: '2027-01-11', dry: 'open', session: true, source: 'health' },
      { date: '2027-01-12', dry: 'open', session: true, source: 'manual' },
      { date: '2027-01-13', dry: 'to_come', session: false, source: null },
    ]);
  });
});

describe('GET /v1/me/days', () => {
  it("answers the person's own days in the range, from the day they joined to the season's end", async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h);
    setClock(h, '2027-01-30T10:00:00Z');
    const ana = await joinsNow(h, sam, 'Ana');
    await answerDry(h, ana, '2027-01-30', { answer: 'drink' });
    await checkIn(h, ana, { ...CHECK_IN, startedAt: '2027-01-30T07:00:00Z', source: 'health' });
    const { days } = await getJson<{ days: DayView[] }>(h, ana, '/v1/me/days?from=2027-01-01&to=2027-02-28');
    expect(days).toEqual([
      { date: '2027-01-30', dry: 'drink', session: { type: 'run', minutes: 42, source: 'health' } },
      { date: '2027-01-31', dry: 'to_come', session: null },
    ]);
  });

  it('refuses a range that is backwards, over 92 days, not dates, or with a parameter it does not name', async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h);
    for (const query of [
      'from=2027-01-31&to=2027-01-01',
      'from=2027-01-01&to=2027-04-03',
      'from=2027-01-01',
      'from=january&to=2027-01-31',
      'from=2027-01-01&to=2027-01-31&weight=80',
    ]) {
      const answer = await h.request({ method: 'GET', url: `/v1/me/days?${query}`, headers: sam.headers });
      expect(errorOf(answer).code).toBe('invalid_request');
    }
    const longest = await h.request({ method: 'GET', url: '/v1/me/days?from=2027-01-01&to=2027-04-02', headers: sam.headers });
    expect(longest.statusCode).toBe(200);
  });
});

describe('GET /v1/boards', () => {
  it('ranks the week and the season, crowns last week, and names nobody by their id', async () => {
    const h = await harness(db, { tuning: { personBurst: 100 } });
    const { sam } = await seasonGroup(h);
    setClock(h, '2027-01-04T08:00:00Z');
    const ana = await joinsNow(h, sam, 'Ana');
    for (const day of ['04', '05', '06']) {
      setClock(h, `2027-01-${day}T20:00:00Z`);
      await checkIn(h, ana, { ...CHECK_IN, startedAt: `2027-01-${day}T07:00:00Z` });
      await answerDry(h, ana, `2027-01-${day}`);
    }
    setClock(h, '2027-01-11T12:00:00Z');
    const boards = await getJson<BoardsView>(h, sam, '/v1/boards');
    const anaId = boards.people.find((person) => person.displayName === 'Ana')?.memberId;
    expect(boards.season).toEqual({ state: 'running', startsOn: '2027-01-01', endsOn: '2027-01-31', weeksSoFar: 3 });
    expect(boards.week).toEqual({ number: 3, startsOn: '2027-01-11', endsOn: '2027-01-17', final: false });
    expect(boards.crowns).toEqual([{ week: 2, holders: [anaId], score: 8 }]);
    expect(boards.people.find((person) => person.memberId === anaId)).toMatchObject({
      you: false,
      holdsCrown: true,
      season: { score: 8, sessions: 3, dryDays: 3 },
    });
    expect(boards.boards.season.score.map((row) => [row.memberId === anaId, row.rank])).toEqual([
      [true, 1],
      [false, 2],
    ]);
    expect(boards.end).toBeNull();
    const raw = (await h.request({ method: 'GET', url: '/v1/boards', headers: ana.headers })).payload;
    expect(raw).not.toContain(sam.id);
  });
});
