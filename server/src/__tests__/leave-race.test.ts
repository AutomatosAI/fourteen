// A write in flight when a leave commits (docs/api.md, "Leaving a group"): for each writer of a
// membership's rows and lines (targets, a dry answer, a check-in and its line, a check-in taken
// back, a plan, a pint press and its line), the leave is made to commit between the route's look-up of the membership and its write,
// on the real schema. The write finds the membership ended: 404 no_group, and no row or live line
// is left on it. PGlite has one connection, so the two are interleaved at that point, in order;
// the lock order that keeps two connections apart is groups/current-member.ts's.
//
// The owner removing a member, with the owner's own leave committed between the route's read of
// their role and the removal: the role is read again under the removal's lock, so the removal is
// refused and the member stays.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { AppDeps } from '../deps.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import { groupOf, leave, memberIdOf, removeMember } from './support/actions.js';
import type { Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { answerDry, checkIn, joinsNow, seasonGroup, setClock, setTargets } from './support/season.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

/** The step a test runs once, just before the wrapped call. */
type Hook = { step: (() => Promise<void>) | null };

function stepBefore<A extends unknown[], R>(call: (...args: A) => Promise<R>, hook: Hook): (...args: A) => Promise<R> {
  return async (...args: A): Promise<R> => {
    const step = hook.step;
    hook.step = null;
    if (step !== null) await step();
    return call(...args);
  };
}

type Writer = Readonly<{
  name: string;
  /** The deps with the step put before the write. */
  around: (deps: AppDeps, hook: Hook) => AppDeps;
  /** What the person does first, then the call that races the leave. */
  before?: (h: Harness, ana: Someone) => Promise<unknown>;
  call: (h: Harness, ana: Someone) => Promise<Readonly<{ statusCode: number }>>;
}>;

const days = (deps: AppDeps, patch: Partial<AppDeps['days']>): AppDeps => ({ ...deps, days: { ...deps.days, ...patch } });
const events = (deps: AppDeps, patch: Partial<AppDeps['chat']['events']>): AppDeps => ({
  ...deps,
  chat: { ...deps.chat, events: { ...deps.chat.events, ...patch } },
});
const RUN = { startedAt: '2027-01-12T07:00:00Z', minutes: 42, type: 'run', source: 'manual' };
const pint = (h: Harness, ana: Someone) => h.request({ method: 'POST', url: '/v1/pint', headers: ana.headers, payload: { tell: 'group' } });

const WRITERS: readonly Writer[] = [
  {
    name: 'targets',
    around: (deps, hook) => days(deps, { setTargetsEvery: stepBefore(deps.days.setTargetsEvery, hook) }),
    call: (h, ana) => setTargets(h, ana, { sessionsAWeek: 3, dry: true }),
  },
  {
    name: 'a dry answer',
    around: (deps, hook) => days(deps, { answerDryEvery: stepBefore(deps.days.answerDryEvery, hook) }),
    before: (h, ana) => setTargets(h, ana, { sessionsAWeek: 3, dry: true }),
    call: (h, ana) => answerDry(h, ana, '2027-01-12'),
  },
  {
    // The check-in and its line are written in one transaction, in every group of the person's.
    name: 'a check-in and its line',
    around: (deps, hook) => days(deps, { checkInEvery: stepBefore(deps.days.checkInEvery, hook) }),
    call: (h, ana) => checkIn(h, ana, RUN),
  },
  {
    name: 'a check-in taken back',
    around: (deps, hook) => days(deps, { deleteCheckInEvery: stepBefore(deps.days.deleteCheckInEvery, hook) }),
    before: (h, ana) => checkIn(h, ana, RUN),
    call: (h, ana) => h.request({ method: 'DELETE', url: '/v1/check-ins/2027-01-12', headers: ana.headers }),
  },
  {
    name: 'a plan',
    around: (deps, hook) => ({
      ...deps,
      chat: { ...deps.chat, plans: { ...deps.chat.plans, putEvery: stepBefore(deps.chat.plans.putEvery, hook) } },
    }),
    call: (h, ana) => h.request({ method: 'PUT', url: '/v1/plans/2027-01-12', headers: ana.headers, payload: { part: 'evening' } }),
  },
  {
    name: 'a pint press',
    around: (deps, hook) => ({
      ...deps,
      chat: { ...deps.chat, pints: { ...deps.chat.pints, record: stepBefore(deps.chat.pints.record, hook) } },
    }),
    call: pint,
  },
  {
    name: "a pint press's line",
    around: (deps, hook) => events(deps, { pintLine: stepBefore(deps.chat.events.pintLine, hook) }),
    call: pint,
  },
];

/** Every row and live line left on the membership. */
async function leftOn(memberId: string): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const table of ['member_targets', 'dry_days', 'check_ins', 'pint_presses']) {
    const found = await db.query(`SELECT count(*)::int AS n FROM ${table} WHERE member_id = $1`, [memberId]);
    counts[table] = (found.rows[0] as { n: number }).n;
  }
  const lines = await db.query(
    "SELECT count(*)::int AS n FROM chat_events WHERE member_id = $1 AND removed_at IS NULL AND type IN ('check_in', 'pint')",
    [memberId],
  );
  return { ...counts, lines: (lines.rows[0] as { n: number }).n };
}

const NOTHING = { member_targets: 0, dry_days: 0, check_ins: 0, pint_presses: 0, lines: 0 };

describe('a write in flight when the membership ends', () => {
  it.each(WRITERS.map((writer) => [writer.name, writer] as const))('%s: refused 404 no_group, nothing left on it', async (_name, writer) => {
    const hook: Hook = { step: null };
    const h = await harness(db, { around: (deps) => writer.around(deps, hook), tuning: { personBurst: 100 } });
    setClock(h, '2027-01-12T10:00:00Z');
    const { sam } = await seasonGroup(h);
    const ana = await joinsNow(h, sam, 'Ana');
    const anaMember = await memberIdOf(h, ana);
    if (writer.before !== undefined) await writer.before(h, ana);
    hook.step = async () => {
      expect((await leave(h, ana)).statusCode).toBe(204);
    };
    const answer = await writer.call(h, ana);
    expect(hook.step).toBeNull();
    expect([answer.statusCode, errorOf(answer as Parameters<typeof errorOf>[0]).code]).toEqual([404, 'no_group']);
    expect(await leftOn(anaMember)).toEqual(NOTHING);
  });
});

describe('a removal in flight when the owner stops being the owner', () => {
  it('is refused 404 no_group, and the member stays, unbanned', async () => {
    const hook: Hook = { step: null };
    const h = await harness(db, {
      around: (deps) => ({ ...deps, groups: { ...deps.groups, leave: stepBefore(deps.groups.leave, hook) } }),
      tuning: { personBurst: 100 },
    });
    setClock(h, '2027-01-12T10:00:00Z');
    const { sam } = await seasonGroup(h);
    const bob = await joinsNow(h, sam, 'Bob');
    const ana = await joinsNow(h, sam, 'Ana');
    const anaMember = await memberIdOf(h, ana);
    hook.step = async () => {
      expect((await leave(h, sam)).statusCode).toBe(204);
    };
    const answer = await removeMember(h, sam, anaMember);
    expect(hook.step).toBeNull();
    expect(answer.statusCode).toBe(404);
    expect(errorOf(answer).code).toBe('no_group');
    expect((await groupOf(h, ana)).members.map((member) => member.memberId)).toContain(anaMember);
    expect([(await groupOf(h, bob)).role, (await groupOf(h, ana)).role].sort()).toEqual(['member', 'owner']);
    expect((await db.query('SELECT 1 FROM group_bans')).rows).toEqual([]);
  });
});
