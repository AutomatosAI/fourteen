// Two things at once in a room (docs/api.md, "Train together"): two servers over one database, two people
// pressing the last thing together, one person opening and joining together, and each write with a leave,
// a removal or the room's end committed between the route's read and it. One start, one push, one line, one
// room a person. PGlite has one connection, so what overlaps is put in order at the point that matters (as
// leave-race.test.ts does); the locks that keep two connections apart are together/store.ts's.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { AppDeps } from '../deps.js';
import type { TogetherStore } from '../together/store.js';
import { deleteAll, leave, pushedTo, removeMember, timeline } from './support/actions.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import type { Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import {
  begun, later, mates, MINUTE, peopleIn, roomCalls, roomFor, roomIn, ROOMY, SECOND, secondServer, took, type Mate, type RoomCalls,
} from './support/rooms.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

/** The step a test runs once, just before the wrapped write. */
type Hook = { step: (() => Promise<unknown>) | null };

function stepBefore<A extends unknown[], R>(write: (...args: A) => Promise<R>, hook: Hook): (...args: A) => Promise<R> {
  return async (...args: A): Promise<R> => {
    const step = hook.step;
    hook.step = null;
    if (step !== null) await step();
    return write(...args);
  };
}

const WRITES = ['open', 'join', 'start', 'progress', 'leave'] as const;

/** The rooms' store with the hook's step before whichever write comes next. */
function hooked(rooms: TogetherStore, hook: Hook): TogetherStore {
  const wrapped = Object.fromEntries(WRITES.map((name) => [name, stepBefore(rooms[name] as (...args: unknown[]) => Promise<unknown>, hook)]));
  return { ...rooms, ...(wrapped as Pick<TogetherStore, (typeof WRITES)[number]>) };
}

async function room<const N extends readonly string[]>(names: N) {
  const hook: Hook = { step: null };
  const around = (deps: AppDeps): AppDeps => ({ ...deps, chat: { ...deps.chat, together: hooked(deps.chat.together, hook) } });
  const h = await harness(db, { ...ROOMY, around });
  const { sam, rest } = await mates(h, names);
  return { h, hook, calls: roomCalls(h.request), sam, rest };
}

const linesOf = async (h: Harness, who: Someone): Promise<number> => (await timeline(h, who)).items.filter((item) => item.type === 'together').length;
const count = async (table: 'together_rooms' | 'together_people'): Promise<number> => (await db.query(`SELECT 1 FROM ${table}`)).rows.length;

describe('two servers over one database', () => {
  it('have one room, one startsAt, one push and one line for it', async () => {
    const { h, calls, sam, rest: [bob] } = await room(['Bob']);
    const other = secondServer(h).calls;
    const opened = await Promise.all([calls.open(sam), other.open(sam)]);
    expect(opened.map((answer) => answer.statusCode).sort()).toEqual([201, 409]);
    expect(await count('together_rooms')).toBe(1);
    const id = (await roomFor(calls, sam))?.id ?? '';
    await Promise.all([calls.join(bob, id), other.join(bob, id)]);
    expect(await count('together_people')).toBe(2);
    const startsAt = new Date(h.clock.now.getTime() + 5 * SECOND).toISOString();
    (await Promise.all([calls.start(sam, id), other.start(sam, id)])).forEach(took);
    later(h, SECOND);
    took(await other.start(sam, id));
    expect([(await roomFor(calls, bob))?.startsAt, (await roomFor(other, bob))?.startsAt]).toEqual([startsAt, startsAt]);
    later(h, 12 * MINUTE);
    (await Promise.all([calls.says(sam, id, 'done', 2), other.says(bob, id, 'done', 2)])).forEach(took);
    await Promise.all([h.jobs(), h.jobs()]);
    await h.idle();
    const invited = pushedTo(h, bob.push).filter((body) => body.endsWith('Join in?')); // the jobs push other things
    expect([invited.length, await linesOf(h, bob)]).toEqual([1, 1]);
  });

  it('end a room due once, with one line, when both run the job', async () => {
    const { h, calls, sam, rest: [bob, ann] } = await room(['Bob', 'Ann']);
    const id = await begun(h, calls, sam, bob, ann);
    for (const who of [sam, bob]) took(await calls.says(who, id, 'done', 2));
    later(h, 3 * 60 * MINUTE);
    const { together } = h.deps.chat;
    expect((await Promise.all([together.endDue(h.clock.now), together.endDue(h.clock.now)])).sort()).toEqual([0, 1]);
    expect(await linesOf(h, ann)).toBe(1);
  });

  it('a start in flight when another server starts it: the first stands', async () => {
    const { h, hook, calls, sam } = await room([]);
    const { id } = roomIn(await calls.open(sam), 201);
    const first = new Date(h.clock.now.getTime() + 5 * SECOND).toISOString();
    hook.step = async () => {
      took(await calls.start(sam, id));
      later(h, 3 * SECOND);
    };
    took(await calls.start(sam, id));
    expect((await roomFor(calls, sam))?.startsAt).toBe(first);
  });
});

describe('two people at once', () => {
  it('pressing the last thing together: over once, one line, both in it', async () => {
    const { h, hook, calls, sam, rest: [bob] } = await room(['Bob']);
    const id = await begun(h, calls, sam, bob);
    later(h, 12 * MINUTE);
    hook.step = async () => took(await calls.says(bob, id, 'done', 2));
    took(await calls.says(sam, id, 'done', 2));
    expect((await roomFor(calls, sam))?.state).toBe('over');
    const [line, ...more] = (await timeline(h, sam)).items.filter((item) => item.type === 'together');
    expect([(line?.data as { people: unknown[] }).people.length, more]).toEqual([2, []]);
  });

  it('a join when the last in it has just left: 404, and nobody is in a room that is over', async () => {
    const { hook, calls, sam, rest: [bob] } = await room(['Bob']);
    const { id } = roomIn(await calls.open(sam), 201);
    hook.step = async () => took(await calls.leaves(sam, id));
    expect(errorOf(await calls.join(bob, id)).code).toBe('not_found');
    expect(await count('together_people')).toBe(0);
  });

  it('a start by the one who had the place a moment ago: 403, once it has passed on and they came back', async () => {
    const { h, hook, calls, sam, rest: [bob] } = await room(['Bob']);
    const { id } = roomIn(await calls.open(sam), 201);
    later(h, SECOND);
    roomIn(await calls.join(bob, id), 200);
    hook.step = async () => {
      took(await calls.leaves(sam, id));
      roomIn(await calls.join(sam, id), 200);
    };
    expect(errorOf(await calls.start(sam, id)).code).toBe('not_yours');
    expect((await roomFor(calls, sam))?.by?.displayName).toBe('Bob');
  });
});

describe('one person at once', () => {
  it('opening and joining: in one room, whichever came first', async () => {
    const { hook, calls, sam, rest: [bob] } = await room(['Bob']);
    const { id } = roomIn(await calls.open(sam), 201);
    hook.step = async () => roomIn(await calls.join(bob, id), 200);
    expect(errorOf(await calls.open(bob)).code).toBe('already_open');
    took(await calls.leaves(bob, id));
    hook.step = async () => roomIn(await calls.open(bob), 201);
    expect(errorOf(await calls.join(bob, id)).code).toBe('already_open');
    expect(peopleIn(await roomFor(calls, sam))).toEqual(['Sam in 0']);
    const both = await Promise.all([calls.leaves(bob, (await roomFor(calls, bob))?.id ?? ''), calls.join(bob, id)]);
    expect(both.map((answer) => answer.statusCode)[0]).toBe(204);
    expect((await db.query('SELECT 1 FROM together_people WHERE member_id = $1', [bob.memberId])).rows.length).toBeLessThanOrEqual(1);
  });
});

type Going = Readonly<{ name: string; go: (h: Harness, sam: Mate, bob: Mate) => Promise<Readonly<{ statusCode: number }>> }>;
const GOING: readonly Going[] = [
  { name: 'their leave of the group', go: (h, _sam, bob) => leave(h, bob) },
  { name: 'their removal', go: (h, sam, bob) => removeMember(h, sam, bob.memberId) },
  { name: 'their delete all', go: (h, _sam, bob) => deleteAll(h, bob) },
];
type Act = Readonly<{ name: string; inIt: boolean; call: (calls: RoomCalls, bob: Mate, id: string) => ReturnType<RoomCalls['join']> }>;
const ACTS: readonly Act[] = [
  { name: 'an opening', inIt: false, call: (calls, bob) => calls.open(bob) },
  { name: 'a join', inIt: false, call: (calls, bob, id) => calls.join(bob, id) },
  { name: 'a move', inIt: true, call: (calls, bob, id) => calls.says(bob, id, 'going', 1) },
  { name: 'a finish', inIt: true, call: (calls, bob, id) => calls.says(bob, id, 'done', 1) },
];

describe('a write in flight when the person goes', () => {
  it.each(ACTS.flatMap((act) => GOING.map((going) => [act.name, going.name, act, going] as const)))('%s and %s: refused, and they are in no room', async (_act, _going, act, going) => {
    const { h, hook, calls, sam, rest: [bob, ann] } = await room(['Bob', 'Ann']);
    const id = await begun(h, calls, sam, ann, ...(act.inIt ? [bob] : []));
    hook.step = async () => expect((await going.go(h, sam, bob)).statusCode).toBe(204);
    const answer = await act.call(calls, bob, id);
    expect(hook.step).toBeNull();
    // nobody any more, once everything is deleted: 401 where the write takes the person's row, as elsewhere
    expect(answer.statusCode === 404 || (going.name === 'their delete all' && answer.statusCode === 401), answer.payload).toBe(true);
    expect(peopleIn(await roomFor(calls, ann))).toEqual(['Sam in 0', 'Ann in 0']);
    expect(await count('together_rooms')).toBe(1);
  });

  it('a move after the room is over, by the clock or by the last to finish: 404, and it is not written', async () => {
    const { h, hook, calls, sam } = await room([]);
    const id = await begun(h, calls, sam);
    later(h, 12 * MINUTE);
    hook.step = async () => took(await calls.leaves(sam, id));
    expect(errorOf(await calls.says(sam, id, 'done', 2)).code).toBe('not_found');
    expect([await roomFor(calls, sam), await linesOf(h, sam)]).toEqual([null, 0]);
  });
});
