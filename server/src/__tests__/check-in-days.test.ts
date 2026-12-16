// GET /v1/today's `checkInDays` agrees with the check-in routes: at each moment, every date it lists
// is taken by POST /v1/check-ins and DELETE /v1/check-ins/{date}, and the days either side of it are
// refused (day_closed or not_in_season), across noon, the season's first day, its last day and the
// day after. One rule decides both (scoring/streak.ts `openDaysOf` over `dayRefusalOf`).

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { TodayView } from '../scoring/index.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import type { Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { checkIn, getJson, joinsNow, seasonGroup, setClock, setTargets } from './support/season.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const DAY_MS = 86_400_000;
const REFUSALS = ['day_closed', 'not_in_season'];

const dayAfter = (date: string, days: number): string => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

async function checkInDays(h: Harness, who: Someone): Promise<readonly string[]> {
  return (await getJson<TodayView>(h, who, '/v1/today')).checkInDays;
}

/** Whether both check-in routes take `date` now; fails the test when they disagree. */
async function taken(h: Harness, who: Someone, date: string): Promise<boolean> {
  const removed = await h.request({ method: 'DELETE', url: `/v1/check-ins/${date}`, headers: who.headers });
  if (date > h.clock.now.toISOString().slice(0, 10)) {
    expect(REFUSALS).toContain(errorOf(removed).code);
    return false;
  }
  const made = await checkIn(h, who, { startedAt: `${date}T06:00:00Z`, minutes: 30, type: 'run', source: 'manual' });
  if (removed.statusCode === 204) {
    expect(made.statusCode).toBeLessThan(300);
    await h.request({ method: 'DELETE', url: `/v1/check-ins/${date}`, headers: who.headers });
    return true;
  }
  expect(REFUSALS).toContain(errorOf(removed).code);
  expect(errorOf(made).code).toBe(errorOf(removed).code);
  return false;
}

/** At the clock's time: what Today lists, and that each listed day and the days around are as the routes say. */
async function agrees(h: Harness, who: Someone, expected: readonly string[]): Promise<void> {
  const listed = await checkInDays(h, who);
  expect(listed).toEqual(expected);
  const today = h.clock.now.toISOString().slice(0, 10);
  for (const date of [dayAfter(today, -2), dayAfter(today, -1), today, dayAfter(today, 1)]) {
    expect({ date, taken: await taken(h, who, date) }).toEqual({ date, taken: listed.includes(date) });
  }
}

describe('checkInDays in GET /v1/today', () => {
  const MOMENTS: ReadonlyArray<readonly [string, string, readonly string[]]> = [
    ["the last day of the warm-up before it", '2026-12-31T10:00:00Z', ['2026-12-30', '2026-12-31']],
    ["the season's first day", '2027-01-01T09:00:00Z', ['2027-01-01']],
    ['the second day, just before noon', '2027-01-02T11:59:00Z', ['2027-01-01', '2027-01-02']],
    ['the second day at noon', '2027-01-02T12:00:00Z', ['2027-01-02']],
    ['a day in the season, morning', '2027-01-17T08:00:00Z', ['2027-01-16', '2027-01-17']],
    ["the season's last day, evening", '2027-01-31T20:00:00Z', ['2027-01-31']],
    ["the season's last day, morning", '2027-01-31T09:00:00Z', ['2027-01-30', '2027-01-31']],
    ['the day after the season, before noon', '2027-02-01T11:59:00Z', ['2027-01-31']],
    ['the day after the season, at noon', '2027-02-01T12:00:00Z', []],
    ['two days after the season', '2027-02-02T09:00:00Z', []],
  ];

  it.each(MOMENTS)('lists exactly the days the check-in routes take: %s', async (_name, at, expected) => {
    const h = await harness(db, { tuning: { personBurst: 200 } });
    setClock(h, '2026-12-20T10:00:00Z');
    const { sam } = await seasonGroup(h);
    setClock(h, at);
    await agrees(h, sam, expected);
  });

  it("never lists a day before the person joined, and is independent of the dry days and the season's state", async () => {
    const h = await harness(db, { tuning: { personBurst: 200 } });
    setClock(h, '2026-12-20T10:00:00Z');
    const { sam } = await seasonGroup(h);
    setClock(h, '2027-01-15T09:00:00Z');
    const ana = await joinsNow(h, sam, 'Ana');
    await agrees(h, ana, ['2027-01-15']);
    setClock(h, '2027-01-16T09:00:00Z');
    await agrees(h, ana, ['2027-01-15', '2027-01-16']);
    expect((await setTargets(h, ana, { sessionsAWeek: 3, dry: false })).statusCode).toBe(200);
    const today = await getJson<TodayView>(h, ana, '/v1/today');
    expect([today.dry.doing, today.checkInDays]).toEqual([false, ['2027-01-15', '2027-01-16']]);
    setClock(h, '2027-02-01T09:00:00Z');
    const after = await getJson<TodayView>(h, ana, '/v1/today');
    expect(after.season.state).not.toBe('running');
    expect(after.checkInDays).toEqual(['2027-01-31']);
  });
});
