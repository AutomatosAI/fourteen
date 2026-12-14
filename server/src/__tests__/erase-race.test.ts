// Delete all and a request already in flight (docs/api.md, "Delete all my data"): a turn, a forget,
// a consent call or a group post that passed the erase guard a moment before the mark must not
// write in Automatos after the erase. The erase's Automatos step never runs while one of the person's leases
// is held (503 automatos_busy with Retry-After; the same call, or the job, finishes it once the
// lease is free), and no lease is taken once the mark is set. PGlite has one connection, so each
// race is run in order at its worst moment, as the leave-race tests run theirs.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { CURRENT_CONSENT_VERSION } from '../consent/store.js';
import type { AppDeps } from '../deps.js';
import { TURN_LEASE_MS } from '../chat/turn-guard.js';
import { LEASE_WAIT_MAX_SECONDS } from '../people/erase.js';
import type { PersonId } from '../people/ids.js';
import { deleteAll, postMessage } from './support/actions.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import { signedUp, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { joinsNow, seasonGroup, setClock } from './support/season.js';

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

const automatos = (deps: AppDeps, patch: Partial<AppDeps['automatos']>): AppDeps => ({
  ...deps,
  automatos: { ...deps.automatos, ...patch },
});

const erases = (h: Harness) => h.core.calls().filter((call) => call.method === 'DELETE' && /\/api\/memory\/end-users\/[^/]+$/.test(call.url));
const roomPosts = (h: Harness) => h.core.calls().filter((call) => call.method === 'POST' && call.url.endsWith('/messages'));
const marks = async (): Promise<number> => (await db.query('SELECT 1 FROM request_marks')).rows.length;
/** The words of every message the person wrote in a room, as Automatos holds them. */
const wordsOf = (h: Harness, who: Someone): unknown[] =>
  [...h.core.world.rooms.values()].flatMap((room) =>
    room.messages.filter((message) => message.author?.id === who.id).map((message) => message.parts),
  );
const REMOVED = [{ type: 'removed' }];
const chats = (h: Harness) => h.core.calls().filter((call) => call.url.endsWith('/api/chat'));
const personRow = async (who: Someone): Promise<number> => (await db.query('SELECT 1 FROM people WHERE id = $1', [who.id])).rows.length;

async function anaInAGroup(h: Harness): Promise<Someone> {
  setClock(h, '2027-01-12T10:00:00Z');
  const { sam } = await seasonGroup(h);
  return joinsNow(h, sam, 'Ana');
}

function turn(h: Harness, who: Someone) {
  return h.request({ method: 'POST', url: '/v1/coaches/trainer/turns', headers: who.headers, payload: { text: 'Knees?' } });
}

function agree(h: Harness, who: Someone) {
  return h.request({ method: 'POST', url: '/v1/consent', headers: who.headers, payload: { version: CURRENT_CONSENT_VERSION } });
}

describe('delete all while a lease is held', () => {
  it('does not call Automatos and answers 503 automatos_busy with Retry-After; the same call finishes once it is free', async () => {
    const h = await harness(db, { tuning: { personBurst: 100 } });
    const ana = await anaInAGroup(h);
    const token = await h.deps.chat.coaches.takeLease(ana.id as PersonId, 'turn', h.clock.now, TURN_LEASE_MS);
    expect(token).not.toBeNull();
    const held = await deleteAll(h, ana);
    expect(held.statusCode).toBe(503);
    expect(errorOf(held).code).toBe('automatos_busy');
    expect(Number(held.headers['retry-after'])).toBe(LEASE_WAIT_MAX_SECONDS);
    expect(erases(h)).toEqual([]);
    expect(h.clerkUsers.deleted).toEqual([]);
    expect(await personRow(ana)).toBe(1);
    await h.deps.chat.coaches.releaseLease(ana.id as PersonId, 'turn', token ?? '');
    expect((await deleteAll(h, ana)).statusCode).toBe(204);
    expect(h.core.world.erased).toEqual([ana.id]);
    expect(await personRow(ana)).toBe(0);
  });

  it('is finished by the job once the lease is free, never while it is held', async () => {
    const h = await harness(db, { tuning: { personBurst: 100 } });
    const ana = await anaInAGroup(h);
    const token = await h.deps.chat.coaches.takeLease(ana.id as PersonId, 'forget', h.clock.now, 60 * 60_000);
    expect((await deleteAll(h, ana)).statusCode).toBe(503);
    setClock(h, '2027-01-12T10:11:00Z');
    await h.jobs();
    expect(erases(h)).toEqual([]);
    expect(await personRow(ana)).toBe(1);
    await h.deps.chat.coaches.releaseLease(ana.id as PersonId, 'forget', token ?? '');
    await h.jobs();
    expect(h.core.world.erased).toEqual([ana.id]);
    expect(await personRow(ana)).toBe(0);
  });

  it('waits for a coach turn in flight: the erase runs after the turn, never before it finished', async () => {
    const hook: Hook = { step: null };
    const h = await harness(db, {
      tuning: { personBurst: 100 },
      around: (deps) => automatos(deps, { privateTurn: stepBefore(deps.automatos.privateTurn, hook) }),
    });
    const ana = await anaInAGroup(h);
    const during: number[] = [];
    hook.step = async () => {
      during.push((await deleteAll(h, ana)).statusCode);
    };
    const answer = await turn(h, ana);
    expect(hook.step).toBeNull();
    await deleteAll(h, ana);
    const calls = h.core.calls();
    expect(calls.indexOf(erases(h)[0] as never)).toBeGreaterThan(calls.indexOf(chats(h)[0] as never));
    expect([during, answer.statusCode]).toEqual([[503], 200]);
    expect(h.core.world.erased).toEqual([ana.id]);
  });

  it('leaves no consent in Automatos when a consent call races the erase', async () => {
    const hook: Hook = { step: null };
    const h = await harness(db, {
      tuning: { personBurst: 100 },
      around: (deps) => automatos(deps, { recordConsent: stepBefore(deps.automatos.recordConsent, hook) }),
    });
    const ana = await signedUp(h);
    const during: number[] = [];
    hook.step = async () => {
      during.push((await deleteAll(h, ana)).statusCode);
    };
    const answer = await agree(h, ana);
    expect(hook.step).toBeNull();
    await deleteAll(h, ana);
    expect(h.core.world.consented.has(ana.id)).toBe(false);
    expect([during, answer.statusCode]).toEqual([[503], 200]);
    expect(h.core.world.erased).toEqual([ana.id]);
  });
});

describe('POST /v1/consent while another of its calls runs', () => {
  it('answers 503 automatos_busy with Retry-After and calls nothing; the record is kept, and the same call finishes it', async () => {
    const h = await harness(db, { tuning: { personBurst: 100 } });
    const ana = await signedUp(h);
    const token = await h.deps.chat.coaches.takeLease(ana.id as PersonId, 'consent', h.clock.now, 60_000);
    const busy = await agree(h, ana);
    expect(busy.statusCode).toBe(503);
    expect([errorOf(busy).code, busy.headers['retry-after']]).toEqual(['automatos_busy', '2']);
    expect(h.core.world.consented.has(ana.id)).toBe(false);
    expect((await db.query('SELECT 1 FROM consents WHERE person_id = $1', [ana.id])).rows).toHaveLength(1);
    await h.deps.chat.coaches.releaseLease(ana.id as PersonId, 'consent', token ?? '');
    expect((await agree(h, ana)).statusCode).toBe(200);
    expect(h.core.world.consented.has(ana.id)).toBe(true);
  });
});

describe('a request that passed the erase guard just before the mark', () => {
  const markedBeforeTheLease = (hook: Hook) => (deps: AppDeps): AppDeps => ({
    ...deps,
    chat: { ...deps.chat, coaches: { ...deps.chat.coaches, takeLease: stepBefore(deps.chat.coaches.takeLease, hook) } },
  });

  it('takes no lease: a turn and a consent call answer 409 erase_in_progress and call nothing', async () => {
    const hook: Hook = { step: null };
    const h = await harness(db, { tuning: { personBurst: 100 }, around: markedBeforeTheLease(hook) });
    const ana = await anaInAGroup(h);
    const bob = await signedUp(h);
    const mark = (who: Someone) => async () => {
      expect(await h.deps.erasing.begin(who.id as PersonId, h.clock.now)).not.toBeNull();
      await h.deps.erasing.release(who.id as PersonId);
    };
    hook.step = mark(ana);
    const turned = await turn(h, ana);
    hook.step = mark(bob);
    const agreed = await agree(h, bob);
    expect([turned.statusCode, agreed.statusCode]).toEqual([409, 409]);
    expect([errorOf(turned).code, errorOf(agreed).code]).toEqual(['erase_in_progress', 'erase_in_progress']);
    expect(chats(h)).toEqual([]);
    expect(h.core.world.consented.has(bob.id)).toBe(false);
    expect((await db.query('SELECT 1 FROM turn_leases')).rows).toEqual([]);
  });
});

/** Steps a test runs, one before each call of the wrapped function, in order. */
function stepsBefore<A extends unknown[], R>(call: (...args: A) => Promise<R>, steps: (() => Promise<void>)[]): (...args: A) => Promise<R> {
  return async (...args: A): Promise<R> => {
    const step = steps.shift();
    if (step !== undefined) await step();
    return call(...args);
  };
}

describe('a group post with no coach, and delete all', () => {
  it('holds the erase back while it is in flight: 503, nothing erased, then the same call finishes and its words go', async () => {
    const steps: (() => Promise<void>)[] = [];
    const h = await harness(db, {
      tuning: { personBurst: 100 },
      around: (deps) => automatos(deps, { postRoomMessage: stepsBefore(deps.automatos.postRoomMessage, steps) }),
    });
    const ana = await anaInAGroup(h);
    const during: number[] = [];
    steps.push(async () => {
      during.push((await deleteAll(h, ana)).statusCode);
    });
    const posted = await postMessage(h, ana, { text: 'MARK-ANA see you at the track' });
    await deleteAll(h, ana);
    expect(wordsOf(h, ana)).toEqual([REMOVED]);
    const calls = h.core.calls();
    expect(calls.indexOf(erases(h)[0] as never)).toBeGreaterThan(calls.indexOf(roomPosts(h)[0] as never));
    expect([during, posted.statusCode]).toEqual([[503], 201]);
    expect(await personRow(ana)).toBe(0);
  });

  it('is not one at a time: two posts by one person at once both go through, each holding its own mark', async () => {
    const steps: (() => Promise<void>)[] = [];
    const h = await harness(db, {
      tuning: { personBurst: 100 },
      around: (deps) => automatos(deps, { postRoomMessage: stepsBefore(deps.automatos.postRoomMessage, steps) }),
    });
    const ana = await anaInAGroup(h);
    const held: number[] = [];
    const second: number[] = [];
    steps.push(
      async () => {
        second.push((await postMessage(h, ana, { text: 'second' })).statusCode);
      },
      async () => {
        held.push(await marks());
      },
    );
    const first = await postMessage(h, ana, { text: 'first' });
    expect([first.statusCode, second, held]).toEqual([201, [201], [2]]);
    expect(await marks()).toBe(0);
  });

  it('that passed the erase guard just before the mark is refused 409 erase_in_progress and writes nothing', async () => {
    const steps: (() => Promise<void>)[] = [];
    const h = await harness(db, {
      tuning: { personBurst: 100 },
      around: (deps) => ({ ...deps, groups: { ...deps.groups, stateOf: stepsBefore(deps.groups.stateOf, steps) } }),
    });
    const ana = await anaInAGroup(h);
    steps.push(async () => {
      expect(await h.deps.erasing.begin(ana.id as PersonId, h.clock.now)).not.toBeNull();
      await h.deps.erasing.release(ana.id as PersonId);
    });
    const answer = await postMessage(h, ana, { text: 'MARK-LATE' });
    expect(roomPosts(h)).toEqual([]);
    expect(answer.statusCode).toBe(409);
    expect(errorOf(answer).code).toBe('erase_in_progress');
    expect(await marks()).toBe(0);
  });

  it("is never put back in the room by another member's sync once their delete all has begun", async () => {
    const h = await harness(db, { tuning: { personBurst: 100 } });
    setClock(h, '2027-01-12T10:00:00Z');
    const { sam } = await seasonGroup(h);
    const ana = await joinsNow(h, sam, 'Ana');
    expect((await postMessage(h, ana, { text: 'Morning' })).statusCode).toBe(201);
    h.clerkUsers.failing = true;
    expect((await deleteAll(h, ana)).statusCode).toBe(502);
    expect(h.core.world.erased).toEqual([ana.id]);
    const [room] = [...h.core.world.rooms.values()];
    if (room === undefined) throw new Error('The group has a room.');
    room.members = room.members.filter((member) => member.id !== sam.id);
    expect((await postMessage(h, sam, { text: 'Still here' })).statusCode).toBe(201);
    const inRoom = room.members.map((member) => member.id);
    expect(inRoom).toContain(sam.id);
    expect(inRoom).not.toContain(ana.id);
  });
});
