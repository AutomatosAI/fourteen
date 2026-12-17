// The group's goal and the figure a member adds to it, through the real routes (docs/api.md, "The
// group's goal"): who may name it, what the group sees (a total and how many, never whose), when a
// figure goes, and the two lines, with no amount in either and each written once.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { Goal } from '../goals/store.js';
import { memberIdOf, postMessage, putSharing, putToken, removeMember, timeline, tokenFor } from './support/actions.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import { pairOf, ROOMY, type Pair } from './support/leagues.js';
import { consented, inviteCodeIn, joined, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { setClock } from './support/season.js';
import { call, LISBON } from './support/several.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());
beforeEach(() => db.reset());

const GOAL = Object.freeze({ title: 'Porto trip', currency: '€', target: 100 });
const GOAL_URL = '/v1/groups/current/goal';
const SHARE_URL = '/v1/me/goal-share';
const SHARING = { checkIns: true, dryDays: true, tellOnCheckIn: true };

async function start(body: object = LISBON): Promise<Readonly<{ h: Harness }> & Pair> {
  const h = await harness(db, { tuning: ROOMY });
  setClock(h, '2027-01-05T10:00:00Z');
  return { h, ...(await pairOf(h, ['Sam', 'Bob'], body)) };
}

async function setGoal(h: Harness, owner: Someone, body: object = GOAL): Promise<Goal> {
  const answer = await call(h, owner, 'PUT', GOAL_URL, body);
  expect(answer.statusCode).toBe(200);
  return answer.json<{ goal: Goal }>().goal;
}

const send = (h: Harness, who: Someone, amount: number, more: object = {}) => call(h, who, 'PUT', SHARE_URL, { amount, currency: '€', ...more });

async function adds(h: Harness, who: Someone, amount: number): Promise<void> {
  const answer = await send(h, who, amount, { start: true });
  expect([answer.statusCode, answer.json()]).toEqual([200, { amount }]);
}

const goalSeen = async (h: Harness, who: Someone): Promise<Goal | null> =>
  (await call(h, who, 'GET', '/v1/groups/current')).json<{ group: { goal: Goal | null } }>().group.goal;
const sharesGoal = async (h: Harness, who: Someone): Promise<boolean> =>
  (await call(h, who, 'GET', '/v1/me/sharing')).json<{ goal: boolean }>().goal;
const goalLines = async (h: Harness, who: Someone) =>
  (await timeline(h, who)).items.filter((item) => item.type?.startsWith('goal')).map((item) => [item.type, item.data]);
const shares = async (): Promise<number> => (await db.query('SELECT 1 FROM goal_shares')).rows.length;
const refused = async (answer: ReturnType<typeof call>): Promise<[number, string]> => {
  const made = await answer;
  return [made.statusCode, errorOf(made).code];
};

describe('PUT and DELETE /v1/groups/current/goal', () => {
  it('names the season’s goal for the owner, with a line, and every member sees it', async () => {
    const { h, owner, member } = await start();
    expect(await goalSeen(h, member)).toBeNull();
    const goal = { title: 'Porto trip', currency: '€', target: 100, total: 0, adding: 0 };
    expect(await setGoal(h, owner, { ...GOAL, title: '  Porto trip ' })).toEqual(goal);
    expect(await goalSeen(h, member)).toEqual(goal);
    expect(await goalLines(h, member)).toEqual([['goal_set', { title: 'Porto trip' }]]);
    expect(await refused(call(h, member, 'PUT', GOAL_URL, GOAL))).toEqual([403, 'owner_only']);
    expect(await refused(call(h, member, 'DELETE', GOAL_URL))).toEqual([403, 'owner_only']);
  });

  it('takes a one-line title of 1 to 40, one of three signs and a whole figure or none', async () => {
    const { h, owner } = await start();
    const wrong = [{ title: '' }, { title: 'a'.repeat(41) }, { title: 'a\nb' }, { currency: '¥' }, { target: 0 }, { target: 100_001 }, { target: 9.5 }, { target: undefined }, { total: 1 }];
    for (const part of wrong) expect(await refused(call(h, owner, 'PUT', GOAL_URL, { ...GOAL, ...part }))).toEqual([400, 'invalid_request']);
    expect((await setGoal(h, owner, { title: 'a'.repeat(40), currency: '$', target: null })).target).toBeNull();
  });

  it('goes with every figure in it', async () => {
    const { h, owner, member } = await start();
    await setGoal(h, owner);
    await adds(h, member, 30);
    for (let n = 0; n < 2; n += 1) expect((await call(h, owner, 'DELETE', GOAL_URL)).statusCode).toBe(204);
    expect([await goalSeen(h, member), await sharesGoal(h, member), await shares()]).toEqual([null, false, 0]);
    expect(await refused(send(h, member, 30))).toEqual([409, 'no_goal']);
  });

  it('keeps the figures when its words or target change, and deletes them when its money does', async () => {
    const { h, owner, member } = await start();
    await setGoal(h, owner);
    await adds(h, member, 30);
    expect(await setGoal(h, owner, { ...GOAL, target: 500 })).toMatchObject({ total: 30, adding: 1 });
    expect((await goalLines(h, owner)).map(([type]) => type)).toEqual(['goal_set']); // the same name is no news
    expect(await setGoal(h, owner, { ...GOAL, title: 'Lisbon trip' })).toMatchObject({ total: 30 });
    expect(await setGoal(h, owner, { ...GOAL, title: 'Lisbon trip', currency: '£' })).toMatchObject({ currency: '£', total: 0, adding: 0 });
    expect(await sharesGoal(h, member)).toBe(false);
    expect(await refused(send(h, member, 40))).toEqual([409, 'currency_differs']);
    expect(await refused(send(h, member, 40, { currency: '£' }))).toEqual([409, 'not_sharing']);
    expect(await shares()).toBe(0);
  });
});

describe('PUT and DELETE /v1/me/goal-share', () => {
  it('keeps one figure a person, and the group sees the total and how many: never whose', async () => {
    const { h, owner, member } = await start();
    await setGoal(h, owner);
    await adds(h, owner, 41_117);
    await adds(h, member, 30);
    expect((await send(h, member, 52_223)).statusCode).toBe(200);
    expect(await goalSeen(h, owner)).toEqual({ ...GOAL, total: 93_340, adding: 2 });
    for (const url of ['/v1/groups/current', '/v1/today', '/v1/boards', '/v1/me/sharing', '/v1/groups/current/chat']) {
      const seen = (await call(h, owner, 'GET', url)).body;
      for (const own of ['41117', '52223']) expect(seen).not.toContain(own);
    }
  });

  it('keeps nothing without start for one that is off, without the wording, or with no goal', async () => {
    const { h, owner, member, group } = await start();
    expect(await refused(send(h, member, 30, { start: true }))).toEqual([409, 'no_goal']);
    await setGoal(h, owner);
    expect(await refused(send(h, member, 30))).toEqual([409, 'not_sharing']);
    expect(await refused(send(h, member, 30, { start: true, currency: '$' }))).toEqual([409, 'currency_differs']);
    const eve = await consented(h, 'Eve');
    await joined(h, eve, inviteCodeIn(group));
    expect(await refused(send(h, eve, 30, { start: true }))).toEqual([403, 'more_consent_required']);
    for (const body of [{ amount: -1 }, { amount: 100_001 }, { amount: 1.5 }, { amount: 1, drinksAWeek: 4 }, { amount: 1, start: false }]) {
      expect(await refused(call(h, member, 'PUT', SHARE_URL, { currency: '€', ...body }))).toEqual([400, 'invalid_request']);
    }
    expect(await shares()).toBe(0);
  });

  it('deletes the figure in the call that turns it off, and in leaving and being removed', async () => {
    const { h, owner, member, group } = await start();
    await setGoal(h, owner);
    await adds(h, member, 30);
    for (let n = 0; n < 2; n += 1) expect((await call(h, member, 'DELETE', SHARE_URL)).statusCode).toBe(204);
    expect([await shares(), await goalSeen(h, owner)]).toEqual([0, { ...GOAL, total: 0, adding: 0 }]);
    await adds(h, member, 30);
    expect((await removeMember(h, owner, await memberIdOf(h, member))).statusCode).toBe(204);
    expect(await shares()).toBe(0);
    const eve = await consented(h, 'Eve');
    await joined(h, eve, inviteCodeIn(group));
    await adds(h, owner, 10);
    expect((await call(h, owner, 'POST', '/v1/groups/current/leave')).statusCode).toBe(204);
    expect(await shares()).toBe(0);
  });

  it('leaves out of the total a person who stepped back, and puts them back when they return', async () => {
    const { h, owner, member } = await start();
    await setGoal(h, owner);
    await adds(h, owner, 10);
    await adds(h, member, 30);
    await putSharing(h, member, { ...SHARING, steppedBack: true });
    expect(await goalSeen(h, owner)).toMatchObject({ total: 10, adding: 1 });
    expect(await sharesGoal(h, member)).toBe(true);
    await putSharing(h, member, { ...SHARING, steppedBack: false });
    expect(await goalSeen(h, owner)).toMatchObject({ total: 40, adding: 2 });
    expect((await putSharing(h, member, { ...SHARING, goal: true })).statusCode).toBe(400);
  });

  it('is the figure of one person in a group of one', async () => {
    const { h, owner, member } = await start();
    await call(h, member, 'POST', '/v1/groups/current/leave');
    await setGoal(h, owner);
    await adds(h, owner, 54);
    expect(await goalSeen(h, owner)).toMatchObject({ total: 54, adding: 1 });
  });
});

describe('the goal reached', () => {
  const reached = async (h: Harness, who: Someone): Promise<number> => (await goalLines(h, who)).filter(([type]) => type === 'goal_reached').length;

  it('is told once, with no amount, however often the total passes it', async () => {
    const { h, owner, member } = await start();
    await setGoal(h, owner);
    await adds(h, owner, 60);
    await adds(h, member, 39);
    expect(await reached(h, owner)).toBe(0);
    await Promise.all([send(h, owner, 70), send(h, member, 50)]);
    expect((await goalLines(h, member)).find(([type]) => type === 'goal_reached')).toEqual(['goal_reached', { title: 'Porto trip' }]);
    await send(h, member, 0);
    await send(h, member, 50);
    await call(h, member, 'DELETE', SHARE_URL);
    await adds(h, member, 90);
    await setGoal(h, owner, { ...GOAL, title: 'Porto, May' });
    expect(await reached(h, owner)).toBe(1);
  });

  it('starts again with another figure to reach, told at once when the total is past it', async () => {
    const { h, owner } = await start();
    await setGoal(h, owner, { ...GOAL, target: null });
    await adds(h, owner, 60);
    expect(await reached(h, owner)).toBe(0);
    await setGoal(h, owner, { ...GOAL, target: 50 });
    expect(await reached(h, owner)).toBe(1);
    await setGoal(h, owner, { ...GOAL, target: 80 });
    expect(await reached(h, owner)).toBe(1);
    await send(h, owner, 80);
    expect(await reached(h, owner)).toBe(2);
  });

  it('is never pushed and never given to a coach', async () => {
    const { h, owner, member } = await start();
    for (const who of [owner, member]) await putToken(h, who, tokenFor(who === owner ? 'sam' : 'bob'));
    await setGoal(h, owner);
    await adds(h, member, 100);
    expect(await reached(h, owner)).toBe(1);
    await postMessage(h, owner, { text: '@Auto how are we doing?', mentions: ['auto'] });
    await h.idle();
    expect(h.expo.sent.filter((message) => JSON.stringify(message).includes('Porto'))).toEqual([]);
    expect(h.core.calls().filter((made) => JSON.stringify(made.body ?? '').includes('Porto'))).toEqual([]);
    expect(h.logs.filter((line) => line.includes('Porto') || line.includes('"amount"'))).toEqual([]);
  });
});

describe('the seasons', () => {
  const nextSeason = async (h: Harness, owner: Someone, startsOn: string, endsOn: string): Promise<void> => {
    const answer = await call(h, owner, 'POST', '/v1/groups/current/seasons', { startsOn, endsOn, targets: LISBON.targets, forfeit: null });
    expect(answer.statusCode).toBe(201);
  };

  it('works before a season and after one has ended; the next season starts with none, and the figures go', async () => {
    const { h, owner, member } = await start({ ...LISBON, season: { startsOn: '2027-01-11', endsOn: '2027-01-31' } });
    await setGoal(h, owner); // in the warm-up
    await adds(h, member, 30);
    setClock(h, '2027-01-11T09:00:00Z');
    expect([await goalSeen(h, member), await sharesGoal(h, member)]).toEqual([null, false]);
    expect(await refused(send(h, member, 30))).toEqual([409, 'no_goal']);
    await h.jobs();
    expect([await shares(), (await db.query('SELECT 1 FROM group_goals')).rows.length]).toEqual([0, 0]);
    setClock(h, '2027-02-10T09:00:00Z'); // the season has ended and no other is to come
    await setGoal(h, owner);
    await adds(h, member, 20);
    expect(await goalSeen(h, owner)).toMatchObject({ total: 20 });
    await nextSeason(h, owner, '2027-02-10', '2027-03-10');
    expect(await goalSeen(h, owner)).toBeNull();
    await h.jobs();
    expect(await shares()).toBe(0);
  });

  it('keeps it for 30 days after the season, or after it last moved', async () => {
    const { h, owner, member } = await start();
    await setGoal(h, owner);
    await adds(h, member, 30);
    setClock(h, '2027-02-20T10:00:00Z');
    await send(h, member, 31);
    setClock(h, '2027-03-03T10:00:00Z'); // 31 days after the season
    await h.jobs();
    expect(await shares()).toBe(1);
    setClock(h, '2027-03-22T10:00:00Z');
    await h.jobs();
    expect(await shares()).toBe(1);
    setClock(h, '2027-03-23T10:00:00Z');
    await h.jobs();
    expect([await shares(), await goalSeen(h, owner)]).toEqual([0, null]);
  });
});
