// The weekly marks (docs/api.md, "The weekly counts"; PRD-004 US-417): every place one is set and in
// which groups, what one holds (four yes-or-no answers and nothing else), who is never marked, and
// that a mark costs its request nothing: a failure is a log line with its class. Then "Count me in
// Fourteen's totals", and what leaving and delete all take.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { WORKOUT } from '../book/__tests__/support/fixtures.js';
import type { AppDeps } from '../deps.js';
import type { Mark } from '../usage/marks-store.js';
import { deleteAll, leave, postMessage } from './support/actions.js';
import { errorOf, harness, type Harness, type HarnessOptions } from './support/harness.js';
import { agreedToMore, consented, startGroup, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { answerDry, checkIn, joinsNow, seasonGroup, setClock, setTargets } from './support/season.js';
import { call, inGroup, twoGroups, type TwoGroups } from './support/several.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const ROOMY: HarnessOptions = Object.freeze({ tuning: { personBurst: 200, writeBurst: 50 } });
const RUN = Object.freeze({ startedAt: '2027-01-12T07:00:00Z', minutes: 42, type: 'run', source: 'manual' });

type Marked = Readonly<{ group: string; week: string; marks: readonly Mark[] }>;

/** A person's marks, by group and week. */
async function marksOf(who: Someone): Promise<Marked[]> {
  const found = await db.query(
    `SELECT g.name, k.week::text AS week, k.opened, k.checked_in, k.answered_dry, k.used_coach
       FROM usage_marks k JOIN members m ON m.id = k.member_id JOIN groups g ON g.id = m.group_id
      WHERE m.person_id = $1 ORDER BY g.name, k.week`,
    [who.id],
  );
  return found.rows.map((held) => {
    const row = held as { name: string; week: string; opened: boolean; checked_in: boolean; answered_dry: boolean; used_coach: boolean };
    const set: readonly (readonly [Mark, boolean])[] = [['opened', row.opened], ['checkedIn', row.checked_in], ['answeredDry', row.answered_dry], ['usedCoach', row.used_coach]];
    return { group: row.name, week: row.week, marks: set.filter(([, on]) => on).map(([mark]) => mark) };
  });
}

type Act = readonly [name: string, act: (h: Harness, two: TwoGroups) => Promise<{ statusCode: number }>, mark: Mark, groups: readonly string[]];

const LISBON = 'Lisbon Lads';
const MADRID = 'Madrid Mornings';
const BOTH = Object.freeze([LISBON, MADRID]);

/** Every place a mark is set: what Ana does, the mark and the groups it is set in. */
const ACTS: readonly Act[] = [
  ['Today is read', (h, { ana, lisbon }) => call(h, ana, 'GET', inGroup('/v1/today', lisbon)), 'opened', BOTH],
  ['a check-in by hand', (h, { ana, lisbon }) => call(h, ana, 'POST', inGroup('/v1/check-ins', lisbon), RUN), 'checkedIn', BOTH],
  ['a dry answer', (h, { ana, lisbon }) => call(h, ana, 'PUT', inGroup('/v1/dry-days/2027-01-12', lisbon), { answer: 'drink' }), 'answeredDry', BOTH],
  ['a private turn', (h, { ana }) => call(h, ana, 'POST', '/v1/coaches/trainer/turns', { text: 'Knees?' }), 'usedCoach', BOTH],
  ['a draft', (h, { ana }) => call(h, ana, 'POST', '/v1/workouts/drafts', { text: 'Legs, please.' }), 'usedCoach', BOTH],
  ['a pint press', (h, { ana, madrid }) => call(h, ana, 'POST', inGroup('/v1/pint', madrid), { tell: 'auto' }), 'usedCoach', [MADRID]],
  [
    'a coach asked in the group chat',
    (h, { ana, lisbon }) => call(h, ana, 'POST', inGroup('/v1/groups/current/chat/messages', lisbon), { text: 'Auto?', mentions: [{ type: 'coach', coach: 'auto' }] }),
    'usedCoach',
    [LISBON],
  ],
];

/** Ana in two groups on Tuesday 12 January 2027, doing dry days, and Trainer answering a draft. */
async function anaInTwo(h: Harness): Promise<TwoGroups> {
  setClock(h, '2027-01-12T10:00:00Z');
  const two = await twoGroups(h);
  expect((await call(h, two.ana, 'PUT', inGroup('/v1/me/targets', two.lisbon), { sessionsAWeek: 3, dry: true })).statusCode).toBe(200);
  return two;
}

const draftsFor = (h: Harness): void => {
  h.core.world.chatLines = () => ['d:{"type":"chat-id","chatId":"chat-1"}', `0:${JSON.stringify(JSON.stringify(WORKOUT))}`];
};

describe('where a mark is set', () => {
  it.each(ACTS)('%s', async (_name, act, mark, groups) => {
    const h = await harness(db, ROOMY);
    const two = await anaInTwo(h);
    draftsFor(h);
    await agreedToMore(h, two.ana);
    expect((await act(h, two)).statusCode).toBeLessThan(300);
    await h.idle();
    expect(await marksOf(two.ana)).toEqual(groups.map((group) => ({ group, week: '2027-01-11', marks: [mark] })));
  });

  it.each(ACTS)('%s: none for a person who has not agreed to the wording that names them, or who turned counting off', async (_name, act) => {
    const h = await harness(db, ROOMY);
    const two = await anaInTwo(h);
    draftsFor(h);
    expect((await act(h, two)).statusCode).toBeLessThan(300);
    await agreedToMore(h, two.ana);
    expect((await call(h, two.ana, 'PUT', '/v1/me/counting', { on: false })).statusCode).toBe(204);
    expect((await act(h, two)).statusCode).toBeLessThan(300);
    await h.idle();
    expect(await marksOf(two.ana)).toEqual([]);
  });

  it('a check-in read from Apple Health or Health Connect, a plain message, a taking back and a refusal set none', async () => {
    const h = await harness(db, ROOMY);
    const { ana, lisbon } = await anaInTwo(h);
    await agreedToMore(h, ana);
    expect((await call(h, ana, 'POST', inGroup('/v1/check-ins', lisbon), { ...RUN, source: 'health' })).statusCode).toBe(201);
    expect((await call(h, ana, 'POST', inGroup('/v1/groups/current/chat/messages', lisbon), { text: 'Morning.' })).statusCode).toBe(201);
    expect((await call(h, ana, 'DELETE', inGroup('/v1/check-ins/2027-01-12', lisbon))).statusCode).toBe(204);
    expect(errorOf(await call(h, ana, 'PUT', inGroup('/v1/dry-days/2026-12-01', lisbon), { answer: 'dry' })).code).toBe('not_in_season');
    expect(errorOf(await call(h, ana, 'POST', inGroup('/v1/check-ins', lisbon), { ...RUN, startedAt: '2027-01-12T12:00:00Z' })).code).toBe('session_not_finished');
    await h.idle();
    expect(await marksOf(ana)).toEqual([]);
  });
});

describe('what a mark is', () => {
  it('is in the week of each group’s own clock, one row a week however often', async () => {
    const h = await harness(db, ROOMY);
    const { ana, lisbon } = await anaInTwo(h);
    await agreedToMore(h, ana);
    setClock(h, '2027-01-17T23:30:00Z'); // Sunday night in Lisbon, Monday already in Madrid
    for (let times = 0; times < 2; times += 1) await call(h, ana, 'GET', inGroup('/v1/today', lisbon));
    await h.idle();
    const sunday = [{ group: LISBON, week: '2027-01-11', marks: ['opened'] }, { group: MADRID, week: '2027-01-18', marks: ['opened'] }];
    expect(await marksOf(ana)).toEqual(sunday);
    setClock(h, '2027-01-18T08:00:00Z');
    await call(h, ana, 'GET', inGroup('/v1/today', lisbon));
    await h.idle();
    expect(await marksOf(ana)).toEqual([sunday[0], { group: LISBON, week: '2027-01-18', marks: ['opened'] }, sunday[1]]);
  });

  it('is four yes-or-no columns beside the membership and the week, and a total names no group or person', async () => {
    const columns = async (table: string): Promise<readonly unknown[]> =>
      (await db.query("SELECT column_name || ' ' || data_type AS is FROM information_schema.columns WHERE table_name = $1 ORDER BY ordinal_position", [table])).rows.map((row) => (row as { is: string }).is);
    expect(await columns('usage_marks')).toEqual(['member_id uuid', 'week date', 'opened boolean', 'checked_in boolean', 'answered_dry boolean', 'used_coach boolean']);
    expect(await columns('usage_totals')).toEqual([
      'cohort date',
      'size_band text',
      'week_number integer',
      ...['groups', 'members', 'opened', 'checked_in', 'answered_dry', 'used_coach'].map((name) => `${name} integer`),
    ]);
  });

  it('writes once a week a mark: after the first, reading Today asks one question and writes nothing', async () => {
    const asked: string[] = [];
    const h = await harness(db, ROOMY);
    const { ana } = await anaInTwo(h);
    await agreedToMore(h, ana);
    const { createMarksStore } = await import('../usage/marks-store.js');
    const watched = createMarksStore({
      ...db,
      query: (text, params) => (asked.push(text), db.query(text, params)),
      transaction: (work) => (asked.push('transaction'), db.transaction(work)),
    });
    const marking = { personId: (await h.store.findOrCreatePerson(ana.clerkUserId as never)).person.id, mark: 'opened', at: h.clock.now } as const;
    await watched.mark(marking);
    expect(asked).toHaveLength(2);
    await watched.mark(marking);
    expect(asked).toHaveLength(3);
  });

  it('never fails the request it rides on, and a failure is logged by its class only', async () => {
    const broken = (deps: AppDeps): AppDeps => ({
      ...deps,
      usage: { ...deps.usage, marks: { ...deps.usage.marks, mark: () => Promise.reject(new TypeError('MARK-SECRET Ana')) } },
    });
    const h = await harness(db, { ...ROOMY, around: broken });
    const two = await anaInTwo(h);
    draftsFor(h);
    await agreedToMore(h, two.ana);
    for (const [name, act] of ACTS) expect((await act(h, two)).statusCode, name).toBeLessThan(300);
    await h.idle();
    const failures = h.logs.filter((line) => line.includes('"later.failed"'));
    expect(failures).toHaveLength(ACTS.length);
    for (const line of failures) {
      expect(JSON.parse(line)).toMatchObject({ call: 'usage-mark', kind: 'TypeError' });
      expect(line).not.toMatch(/MARK-SECRET|Ana/);
    }
  });
});

describe("Count me in Fourteen's totals", () => {
  it('is on until turned off; off deletes the marks made, in every group and week, and none is made until it is on again', async () => {
    const h = await harness(db, ROOMY);
    const { ana, sam, lisbon } = await anaInTwo(h);
    for (const who of [ana, sam]) await agreedToMore(h, who);
    const counting = async (): Promise<unknown> => (await call(h, ana, 'GET', '/v1/me')).json<{ counting: unknown }>().counting;
    const opens = async (): Promise<void> => {
      for (const who of [ana, sam]) await call(h, who, 'GET', inGroup('/v1/today', lisbon));
      await h.idle();
    };
    expect(await counting()).toBe(true);
    await opens();
    setClock(h, '2027-01-18T09:00:00Z'); // last week is over and not final: both weeks' marks are held
    await opens();
    expect(await marksOf(ana)).toHaveLength(4);
    const off = await call(h, ana, 'PUT', '/v1/me/counting', { on: false });
    expect([off.statusCode, off.payload, await counting()]).toEqual([204, '', false]);
    await opens();
    expect([(await marksOf(ana)).length, (await marksOf(sam)).length]).toEqual([0, 2]);
    expect((await call(h, ana, 'PUT', '/v1/me/counting', { on: true })).statusCode).toBe(204);
    expect([await counting(), (await marksOf(ana)).length]).toEqual([true, 0]);
    await opens();
    expect((await marksOf(ana)).map((held) => held.week)).toEqual(['2027-01-18', '2027-01-18']);
    for (const payload of [{}, { on: 'no' }, { on: true, since: 1 }]) expect(errorOf(await call(h, ana, 'PUT', '/v1/me/counting', payload)).code).toBe('invalid_request');
    const set = h.logs.find((line) => line.includes('"counting.set"'));
    expect(Object.keys(JSON.parse(set ?? '{}') as object)).not.toContain('kind');
  });

  it('needs no group, and no agreement to the newest wording', async () => {
    const h = await harness(db, ROOMY);
    const alone = await consented(h, 'Alone');
    expect((await call(h, alone, 'PUT', '/v1/me/counting', { on: false })).statusCode).toBe(204);
    expect((await call(h, alone, 'GET', '/v1/me')).json()).toMatchObject({ counting: false });
  });
});

describe('leaving and delete all', () => {
  it('take the marks with the membership, and nobody else’s', async () => {
    const h = await harness(db, ROOMY);
    setClock(h, '2027-01-12T10:00:00Z');
    const { sam } = await seasonGroup(h);
    const bob = await joinsNow(h, sam, 'Bob');
    const ana = await joinsNow(h, sam, 'Ana');
    for (const who of [sam, bob, ana]) {
      await agreedToMore(h, who);
      await setTargets(h, who, { sessionsAWeek: 3, dry: true });
      await answerDry(h, who, '2027-01-12');
      await checkIn(h, who, RUN);
    }
    await h.idle();
    expect((await leave(h, bob)).statusCode).toBe(204);
    expect([(await marksOf(bob)).length, (await marksOf(ana)).length]).toEqual([0, 1]);
    expect((await deleteAll(h, ana)).statusCode).toBe(204);
    expect((await db.query('SELECT member_id FROM usage_marks')).rows).toHaveLength(1);
    expect((await marksOf(sam)).map((held) => held.marks)).toEqual([['checkedIn', 'answeredDry']]);
    expect((await postMessage(h, sam, { text: 'Still here.' })).statusCode).toBe(201);
  });

  it('leave no mark behind when one is being set at the same moment', async () => {
    const h = await harness(db, ROOMY);
    setClock(h, '2027-01-12T10:00:00Z');
    const sam = await consented(h, 'Sam');
    await startGroup(h, sam);
    await agreedToMore(h, sam);
    await Promise.all([call(h, sam, 'GET', '/v1/today'), call(h, sam, 'PUT', '/v1/me/counting', { on: false })]);
    await h.idle();
    expect(await marksOf(sam)).toEqual([]);
    expect((await call(h, sam, 'PUT', '/v1/me/counting', { on: true })).statusCode).toBe(204);
    await Promise.all([call(h, sam, 'GET', '/v1/today'), deleteAll(h, sam)]);
    await h.idle();
    expect((await db.query('SELECT 1 FROM usage_marks')).rows).toEqual([]);
  });
});
