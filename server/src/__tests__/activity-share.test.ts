// Steps and distance shared with a group (docs/api.md, "Steps and distance shared"): PUT and DELETE
// /v1/me/activity-share/{kind}, the wording that names them, only a start turns a share on, the
// steps and distance boards in GET /v1/boards (only those who share, never a person who stepped
// back, never a score or a crown), the switches in GET /v1/me/sharing, and that the totals go when
// the share is turned off, on leaving and on delete all.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ACTIVITY_CONSENT_VERSION } from '../consent/store.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import { deleteAll, leave, memberIdOf, putSharing } from './support/actions.js';
import type { Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { getJson, joinsNow, seasonGroup, setClock } from './support/season.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

type Board = { week: string; people: Array<{ memberId: string; displayName: string; total: number; rank: number }> } | null;
type Boards = { steps: Board; distance: Board; crowns: unknown[]; people: Array<{ memberId: string; holdsCrown: boolean }> };

/** January 2027's second week (Monday 4 to Sunday 10). */
const WEEK = '2027-01-04';

function send(h: Harness, who: Someone, kind: string, payload: object) {
  return h.request({ method: 'PUT', url: `/v1/me/activity-share/${kind}`, headers: who.headers, payload });
}

const start = (h: Harness, who: Someone, kind: string, total: number, week = WEEK) =>
  send(h, who, kind, { week, total, start: true });

const stop = (h: Harness, who: Someone, kind: string) =>
  h.request({ method: 'DELETE', url: `/v1/me/activity-share/${kind}`, headers: who.headers });

async function agreeToActivity(h: Harness, who: Someone): Promise<void> {
  const answer = await h.request({ method: 'POST', url: '/v1/consent', headers: who.headers, payload: { version: ACTIVITY_CONSENT_VERSION } });
  expect(answer.statusCode).toBe(200);
}

const boardsOf = (h: Harness, who: Someone) => getJson<Boards>(h, who, '/v1/boards');

async function weeksKept(): Promise<readonly unknown[]> {
  return (await db.query('SELECT kind, week::text AS week, total FROM activity_weeks ORDER BY kind, total')).rows;
}

async function sharesKept(): Promise<number> {
  return (await db.query('SELECT member_id FROM activity_shares')).rows.length;
}

/** Sam (owner) and Bob, both on the wording that names the share, on Tuesday 5 January. */
async function twoInAGroup(h: Harness): Promise<Readonly<{ sam: Someone; bob: Someone }>> {
  setClock(h, '2027-01-05T08:00:00Z');
  const { sam } = await seasonGroup(h);
  const bob = await joinsNow(h, sam, 'Bob');
  for (const who of [sam, bob]) await agreeToActivity(h, who);
  return { sam, bob };
}

describe('PUT /v1/me/activity-share/{kind}', () => {
  it('turns a share on with the week’s total, keeps the total only, and brings it up to date', async () => {
    const h = await harness(db, { tuning: { writeBurst: 20 } });
    const { sam } = await twoInAGroup(h);
    expect(await getJson(h, sam, '/v1/me/sharing')).toMatchObject({ steps: false, distance: false });
    expect((await start(h, sam, 'steps', 41_300)).json()).toEqual({ kind: 'steps', week: WEEK, total: 41_300 });
    expect((await send(h, sam, 'steps', { week: WEEK, total: 52_000 })).json()).toEqual({ kind: 'steps', week: WEEK, total: 52_000 });
    expect(await weeksKept()).toEqual([{ kind: 'steps', week: WEEK, total: 52_000 }]);
    expect(await getJson(h, sam, '/v1/me/sharing')).toMatchObject({ steps: true, distance: false });
  });

  it('refuses a wrong body 400, an older wording 403, no share 409 and a closed week 409, keeping nothing', async () => {
    const h = await harness(db, { tuning: { writeBurst: 40, personBurst: 100 } });
    setClock(h, '2027-01-05T08:00:00Z');
    const { sam } = await seasonGroup(h);
    const old = await send(h, sam, 'steps', { week: WEEK, total: 10, start: true });
    expect(old.statusCode).toBe(403);
    expect(errorOf(old).code).toBe('activity_consent_required');
    const consentOf = async () => (await getJson<{ consent: { activity: boolean; current: string } }>(h, sam, '/v1/me')).consent;
    expect(await consentOf()).toMatchObject({ activity: false, current: '2027-03' });
    await agreeToActivity(h, sam);
    expect(await consentOf()).toMatchObject({ activity: true, current: '2027-03' });
    const bodies = [{}, { week: WEEK }, { week: WEEK, total: -1 }, { week: WEEK, total: 1.5 }, { week: 'monday', total: 1 }, { week: WEEK, total: 1, start: false }];
    for (const payload of bodies) expect(errorOf(await send(h, sam, 'steps', payload)).code).toBe('invalid_request');
    expect(errorOf(await start(h, sam, 'steps', 1_000_001)).code).toBe('invalid_request');
    expect(errorOf(await start(h, sam, 'sleep', 7)).code).toBe('invalid_request');
    expect(errorOf(await send(h, sam, 'steps', { week: WEEK, total: 10 })).code).toBe('not_sharing');
    expect(errorOf(await start(h, sam, 'steps', 10, '2027-01-11')).code).toBe('week_closed');
    expect(errorOf(await start(h, sam, 'steps', 10, '2027-01-05')).code).toBe('week_closed');
    expect(await weeksKept()).toEqual([]);
    expect(await sharesKept()).toBe(0);
  });

  it('takes last week’s total until its last day closes at noon the day after', async () => {
    const h = await harness(db, { tuning: { writeBurst: 20 } });
    const { sam } = await twoInAGroup(h);
    setClock(h, '2027-01-11T11:00:00Z');
    expect((await start(h, sam, 'distance', 12_400)).statusCode).toBe(200);
    setClock(h, '2027-01-11T12:30:00Z');
    expect(errorOf(await send(h, sam, 'distance', { week: WEEK, total: 13_000 })).code).toBe('week_closed');
    expect((await send(h, sam, 'distance', { week: '2027-01-11', total: 3_000 })).statusCode).toBe(200);
  });
});

describe('the steps and distance boards', () => {
  it('list only those who share, by total, never score or crown, and drop one who stepped back', async () => {
    const h = await harness(db, { tuning: { writeBurst: 20 } });
    const { sam, bob } = await twoInAGroup(h);
    expect(await boardsOf(h, bob)).toMatchObject({ steps: null, distance: null });
    await start(h, sam, 'steps', 40_000);
    await start(h, bob, 'steps', 40_000);
    await start(h, bob, 'distance', 0);
    const boards = await boardsOf(h, bob);
    expect(boards.steps?.week).toBe(WEEK);
    expect(boards.steps?.people.map((row) => [row.displayName, row.total, row.rank])).toEqual([
      ['Bob', 40_000, 1],
      ['Sam', 40_000, 1],
    ]);
    expect(boards.distance?.people.map((row) => row.displayName)).toEqual(['Bob']);
    expect(boards.people.some((row) => row.holdsCrown)).toBe(false);
    await putSharing(h, sam, { checkIns: true, dryDays: true, tellOnCheckIn: true, steppedBack: true });
    expect((await boardsOf(h, bob)).steps?.people.map((row) => row.displayName)).toEqual(['Bob']);
  });

  it('shows a share with no total yet as 0, and nothing once it is turned off', async () => {
    const h = await harness(db, { tuning: { writeBurst: 20 } });
    const { sam, bob } = await twoInAGroup(h);
    await start(h, sam, 'steps', 9_000);
    setClock(h, '2027-01-12T08:00:00Z');
    expect((await boardsOf(h, bob)).steps?.people).toEqual([
      { memberId: await memberIdOf(h, sam), displayName: 'Sam', total: 0, rank: 1 },
    ]);
    expect((await stop(h, sam, 'steps')).statusCode).toBe(204);
    expect((await stop(h, sam, 'steps')).statusCode).toBe(204);
    expect(await boardsOf(h, bob)).toMatchObject({ steps: null });
    expect(await weeksKept()).toEqual([]);
  });
});

describe('when the totals go', () => {
  it('goes with the membership on leaving, and with everything on delete all', async () => {
    const h = await harness(db, { tuning: { writeBurst: 20 } });
    const { sam, bob } = await twoInAGroup(h);
    await start(h, bob, 'steps', 5_000);
    await start(h, sam, 'distance', 8_000);
    expect((await leave(h, bob)).statusCode).toBe(204);
    expect(await weeksKept()).toEqual([{ kind: 'distance', week: WEEK, total: 8_000 }]);
    expect((await deleteAll(h, sam)).statusCode).toBe(204);
    expect(await weeksKept()).toEqual([]);
    expect(await sharesKept()).toBe(0);
  });

  it('expires a season’s totals once the next season has begun', async () => {
    const h = await harness(db, { tuning: { writeBurst: 20 } });
    const { sam } = await twoInAGroup(h);
    await start(h, sam, 'steps', 5_000);
    expect(await h.deps.activity.expire(new Date('2027-01-20T08:00:00Z'))).toBe(0);
    expect(await h.deps.activity.expire(new Date('2027-03-15T08:00:00Z'))).toBe(1);
    expect(await weeksKept()).toEqual([]);
    expect(await sharesKept()).toBe(1);
  });
});
