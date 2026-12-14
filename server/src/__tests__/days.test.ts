// The season's days through the routes: targets, dry-day answers and check-ins. A day open until
// noon the next day in the group's zone (east and west of UTC, and on a day the clocks change),
// days outside the season or before joining, a person not doing dry days, one check-in a person a
// day (two sent at once make one row; health takes the place of manual, never the other way), and
// no field the contract does not name (a weight, a place, a heart rate) taken in.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { errorOf, harness } from './support/harness.js';
import { consented } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { answerDry, CHECK_IN, checkIn, getJson, joinsNow, seasonGroup, setClock, setTargets } from './support/season.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const codeOf = async (answer: Promise<{ json: <T>() => T }>) => (await answer).json<{ error: { code: string } }>().error.code;

describe('PUT /v1/me/targets', () => {
  it('keeps the targets, shows them on GET /v1/me, and is null before', async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h);
    expect((await getJson<{ targets: unknown }>(h, sam, '/v1/me')).targets).toBeNull();
    const answer = await setTargets(h, sam, { sessionsAWeek: 4, dry: false });
    expect(answer.statusCode).toBe(200);
    expect(answer.json()).toEqual({ sessionsAWeek: 4, dry: false });
    expect((await getJson<{ targets: unknown }>(h, sam, '/v1/me')).targets).toEqual({ sessionsAWeek: 4, dry: false });
    expect(h.logs.some((line) => line.includes('"event":"targets.set"'))).toBe(true);
  });

  it('refuses a number out of range, a field it does not name, and a person in no group', async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h);
    for (const payload of [{ sessionsAWeek: 8, dry: true }, { sessionsAWeek: 0, dry: true }, { sessionsAWeek: 3, dry: true, weight: 80 }]) {
      expect(errorOf(await setTargets(h, sam, payload)).code).toBe('invalid_request');
    }
    const loner = await consented(h, 'Lou');
    expect(errorOf(await setTargets(h, loner, { sessionsAWeek: 3, dry: true })).code).toBe('no_group');
  });
});

describe('PUT /v1/dry-days/{date}', () => {
  it('takes and changes an answer for today and, until noon, yesterday', async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h);
    setClock(h, '2027-01-17T10:00:00Z');
    const answer = await answerDry(h, sam, '2027-01-17');
    expect(answer.statusCode).toBe(200);
    expect(answer.json()).toEqual({ date: '2027-01-17', answer: 'dry', answeredAt: '2027-01-17T10:00:00.000Z' });
    expect((await answerDry(h, sam, '2027-01-17', { answer: 'drink' })).json()).toMatchObject({ answer: 'drink' });
    expect((await answerDry(h, sam, '2027-01-16')).statusCode).toBe(200);
    setClock(h, '2027-01-17T12:00:00Z');
    expect(errorOf(await answerDry(h, sam, '2027-01-16')).code).toBe('day_closed');
    expect(errorOf(await answerDry(h, sam, '2027-01-18')).code).toBe('day_closed');
  });

  it('refuses a day outside the season or before the person joined, and a date that is not one', async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h);
    setClock(h, '2027-01-13T09:00:00Z');
    const ana = await joinsNow(h, sam, 'Ana');
    expect(errorOf(await answerDry(h, ana, '2027-01-12')).code).toBe('not_in_season');
    expect((await answerDry(h, sam, '2027-01-12')).statusCode).toBe(200);
    setClock(h, '2027-02-01T09:00:00Z');
    expect(errorOf(await answerDry(h, sam, '2027-02-01')).code).toBe('not_in_season');
    expect((await answerDry(h, sam, '2027-01-31')).statusCode).toBe(200);
    for (const date of ['2027-02-30', 'yesterday', '2027-1-5']) {
      expect(errorOf(await answerDry(h, sam, date)).code).toBe('invalid_request');
    }
    for (const payload of [{ answer: 'maybe' }, { answer: 'dry', weight: 80 }, {}]) {
      expect(errorOf(await answerDry(h, sam, '2027-01-31', payload)).code).toBe('invalid_request');
    }
  });

  it('refuses 409 not_doing_dry to a person not doing them, from the week they said so', async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h);
    setClock(h, '2027-01-18T09:00:00Z');
    await setTargets(h, sam, { sessionsAWeek: 3, dry: false });
    expect(errorOf(await answerDry(h, sam, '2027-01-18')).code).toBe('not_doing_dry');
    expect((await answerDry(h, sam, '2027-01-17')).statusCode).toBe(200);
    expect(errorOf(await answerDry(h, sam, '2027-02-02')).code).toBe('not_in_season');
  });

  it.each([
    ['Pacific/Auckland (UTC+13)', 'Pacific/Auckland', '2027-01-16T22:59:00Z', '2027-01-16T23:00:00Z'],
    ['America/Los_Angeles (UTC-8)', 'America/Los_Angeles', '2027-01-17T19:59:00Z', '2027-01-17T20:00:00Z'],
  ])('closes yesterday at noon in %s', async (_name, zone, before, after) => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h, zone);
    setClock(h, before);
    expect((await answerDry(h, sam, '2027-01-16')).statusCode).toBe(200);
    setClock(h, after);
    expect(errorOf(await answerDry(h, sam, '2027-01-16')).code).toBe('day_closed');
  });

  it('closes yesterday at noon on the clocks on the day they change (New York, 14 March 2027)', async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h, 'America/New_York', { startsOn: '2027-03-01', endsOn: '2027-03-31' });
    setClock(h, '2027-03-14T15:59:00Z');
    expect((await answerDry(h, sam, '2027-03-13')).statusCode).toBe(200);
    setClock(h, '2027-03-14T16:00:00Z');
    expect(errorOf(await answerDry(h, sam, '2027-03-13')).code).toBe('day_closed');
  });
});

describe('POST /v1/check-ins', () => {
  it('makes the day a check-in day once: 201, then 200 with the one already there', async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h);
    setClock(h, '2027-01-17T10:00:00Z');
    const first = await checkIn(h, sam);
    expect(first.statusCode).toBe(201);
    expect(first.json()).toEqual({
      checkIn: { date: '2027-01-17', startedAt: '2027-01-17T07:00:00.000Z', minutes: 42, type: 'run', source: 'manual' },
    });
    const second = await checkIn(h, sam, { ...CHECK_IN, startedAt: '2027-01-17T08:00:00Z', minutes: 90 });
    expect(second.statusCode).toBe(200);
    expect(second.json()).toMatchObject({ checkIn: { minutes: 42, source: 'manual' } });
    expect(h.logs.some((line) => line.includes('"event":"check_in.recorded"') && line.includes('"kind":"kept"'))).toBe(true);
  });

  it('lets health take the place of manual on an open day, and never manual the place of health', async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h);
    setClock(h, '2027-01-17T10:00:00Z');
    await checkIn(h, sam);
    const health = await checkIn(h, sam, { ...CHECK_IN, minutes: 55, type: 'strength', source: 'health' });
    expect(health.statusCode).toBe(200);
    expect(health.json()).toMatchObject({ checkIn: { minutes: 55, type: 'strength', source: 'health' } });
    const manual = await checkIn(h, sam, { ...CHECK_IN, minutes: 30 });
    expect(manual.json()).toMatchObject({ checkIn: { minutes: 55, source: 'health' } });
    const again = await checkIn(h, sam, { ...CHECK_IN, minutes: 70, source: 'health' });
    expect(again.json()).toMatchObject({ checkIn: { minutes: 55, source: 'health' } });
  });

  it('makes one row of two sent at once for one day', async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h);
    setClock(h, '2027-01-17T10:00:00Z');
    const both = await Promise.all([checkIn(h, sam), checkIn(h, sam, { ...CHECK_IN, minutes: 50 })]);
    expect(both.map((answer) => answer.statusCode).sort()).toEqual([200, 201]);
    const rows = await db.query("SELECT count(*)::int AS n FROM check_ins WHERE day = '2027-01-17'");
    expect(rows.rows[0]).toEqual({ n: 1 });
  });

  it("works out the day from startedAt in the group's zone, and refuses a closed day or one outside the season", async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h, 'America/Los_Angeles');
    setClock(h, '2027-01-17T10:00:00Z');
    const late = await checkIn(h, sam, { ...CHECK_IN, startedAt: '2027-01-17T05:00:00Z' });
    expect(late.json()).toMatchObject({ checkIn: { date: '2027-01-16' } });
    expect(await codeOf(checkIn(h, sam, { ...CHECK_IN, startedAt: '2027-01-15T18:00:00Z' }))).toBe('day_closed');
    expect(await codeOf(checkIn(h, sam, { ...CHECK_IN, startedAt: '2026-12-31T18:00:00Z' }))).toBe('not_in_season');
  });

  it('takes only a finished session: ending now or up to 5 minutes ahead, never later, and keeps nothing it refuses', async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h);
    setClock(h, '2027-01-17T10:00:00Z');
    const undo = () => h.request({ method: 'DELETE', url: '/v1/check-ins/2027-01-17', headers: sam.headers });
    const endsAt = (startedAt: string) => checkIn(h, sam, { ...CHECK_IN, startedAt, minutes: 42 });
    expect((await endsAt('2027-01-17T09:18:00Z')).statusCode).toBe(201);
    await undo();
    expect((await endsAt('2027-01-17T09:22:00Z')).statusCode).toBe(201);
    await undo();
    for (const startedAt of ['2027-01-17T09:24:00Z', '2027-01-17T23:00:00Z', '2027-02-03T07:00:00Z']) {
      expect(await codeOf(endsAt(startedAt))).toBe('session_not_finished');
    }
    expect((await db.query('SELECT count(*)::int AS n FROM check_ins')).rows[0]).toEqual({ n: 0 });
  });

  it('refuses under 20 minutes, an unknown type, and any field it does not name (a weight, a place, a heart rate)', async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h);
    setClock(h, '2027-01-17T10:00:00Z');
    const bad = [
      { ...CHECK_IN, minutes: 19 },
      { ...CHECK_IN, minutes: 601 },
      { ...CHECK_IN, type: 'golf' },
      { ...CHECK_IN, source: 'watch' },
      { ...CHECK_IN, startedAt: 'this morning' },
      { ...CHECK_IN, weight: 80 },
      { ...CHECK_IN, place: 'Cascais' },
      { ...CHECK_IN, heartRate: 150 },
      { ...CHECK_IN, date: '2027-01-17' },
    ];
    for (const payload of bad) expect(await codeOf(checkIn(h, sam, payload))).toBe('invalid_request');
  });
});

describe('DELETE /v1/check-ins/{date}', () => {
  it('takes back the check-in of an open day, and refuses a closed one', async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h);
    setClock(h, '2027-01-17T10:00:00Z');
    await checkIn(h, sam);
    await checkIn(h, sam, { ...CHECK_IN, startedAt: '2027-01-16T07:00:00Z' });
    const gone = await h.request({ method: 'DELETE', url: '/v1/check-ins/2027-01-17', headers: sam.headers });
    expect(gone.statusCode).toBe(204);
    const again = await h.request({ method: 'DELETE', url: '/v1/check-ins/2027-01-17', headers: sam.headers });
    expect(again.statusCode).toBe(204);
    expect((await checkIn(h, sam)).statusCode).toBe(201);
    setClock(h, '2027-01-17T12:00:00Z');
    const closed = await h.request({ method: 'DELETE', url: '/v1/check-ins/2027-01-16', headers: sam.headers });
    expect(errorOf(closed).code).toBe('day_closed');
    const outside = await h.request({ method: 'DELETE', url: '/v1/check-ins/2027-02-16', headers: sam.headers });
    expect(errorOf(outside).code).toBe('not_in_season');
  });
});

describe('a person in no group', () => {
  it('is answered 404 no_group by every route of the season', async () => {
    const h = await harness(db);
    const lou = await consented(h, 'Lou');
    const calls = [
      answerDry(h, lou, '2027-01-17'),
      checkIn(h, lou),
      h.request({ method: 'DELETE', url: '/v1/check-ins/2027-01-17', headers: lou.headers }),
      h.request({ method: 'GET', url: '/v1/today', headers: lou.headers }),
      h.request({ method: 'GET', url: '/v1/boards', headers: lou.headers }),
      h.request({ method: 'GET', url: '/v1/me/days?from=2027-01-01&to=2027-01-31', headers: lou.headers }),
    ];
    for (const answer of await Promise.all(calls)) expect(errorOf(answer).code).toBe('no_group');
  });
});
