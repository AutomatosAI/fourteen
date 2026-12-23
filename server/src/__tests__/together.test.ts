// Train together through the real app (docs/api.md; PRD-009 US-903): a room opened with a workout the server
// reads itself, joined, started, followed and left; the time to join a moment before it is up and at it;
// the consent it needs; and who starts it when the one who opened it goes. Its end is together-end.test.ts's.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { WORKOUT, RECIPE } from '../book/__tests__/support/fixtures.js';
import { PROGRAMME } from '../drafts/__tests__/support/ahead.js';
import { stepsOf } from '../together/schemas.js';
import { block, deleteAll, leave, pushedTo } from './support/actions.js';
import { errorOf, harness } from './support/harness.js';
import { agreedToMore, consented } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import {
  agreedToShared, begun, HOUR, later, LEGS, mates, MINUTE, peopleIn, roomCalls, roomFor, roomIn, ROOMY, SECOND, todayFor, took,
} from './support/rooms.js';
import { joinsNow } from './support/season.js';
import { call, inGroup, twoGroups } from './support/several.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

async function room<const N extends readonly string[]>(names: N) {
  const h = await harness(db, ROOMY);
  const { sam, rest } = await mates(h, names);
  return { h, calls: roomCalls(h.request), sam, rest };
}

const codeOf = (answer: Parameters<typeof errorOf>[0]): [number, string] => [answer.statusCode, errorOf(answer).code];

describe('opening a room', () => {
  it('answers the whole of it, waiting, with the one who opened it in it; the group sees it now and on Today', async () => {
    const { h, calls, sam, rest: [bob] } = await room(['Bob']);
    const opened = roomIn(await calls.open(sam), 201);
    expect(opened).toMatchObject({ state: 'waiting', by: { memberId: sam.memberId, displayName: 'Sam', you: true }, writer: 'trainer', startsAt: null, now: h.clock.now.toISOString() });
    expect(opened.checkIn).not.toBeNull();
    expect(opened.people).toEqual([{ member: opened.by, state: 'in', step: 0, steps: stepsOf(opened.content), minutes: null }]);
    const seen = await roomFor(calls, bob);
    expect([seen?.id, seen?.by, peopleIn(seen)]).toEqual([opened.id, { memberId: sam.memberId, displayName: 'Sam', you: false }, ['Sam in 0']]);
    expect(await todayFor(h, bob)).toEqual({ id: opened.id, by: seen?.by, title: opened.content.title, state: 'waiting' });
    await h.idle();
    expect([pushedTo(h, bob.push), pushedTo(h, sam.push)]).toEqual([[`Sam is about to start ${opened.content.title}. Join in?`], []]);
  });

  it('takes one of the caller’s own book, with no check-in to offer', async () => {
    const { calls, h, sam } = await room([]);
    const { id } = (await call(h, sam, 'POST', '/v1/book', { content: WORKOUT })).json<{ item: { id: string } }>().item;
    const opened = roomIn(await calls.open(sam, { type: 'book', id }), 201);
    expect(opened).toMatchObject({ content: WORKOUT, writer: null, checkIn: null });
    expect(opened.people[0]?.steps).toBe(stepsOf(opened.content)); // the database's own count, rounds in it
  });

  it('takes a session of the caller’s own programme by its place, and nobody else’s', async () => {
    const { calls, h, sam, rest: [bob] } = await room(['Bob']);
    await agreedToMore(h, sam);
    const kept = await call(h, sam, 'POST', '/v1/programmes', { content: PROGRAMME });
    const { id } = kept.json<{ programme: { id: string } }>().programme;
    const last = PROGRAMME.sessions.length - 1;
    expect(codeOf(await calls.open(bob, { type: 'programme', id, session: 0 }))).toEqual([404, 'item_not_found']);
    expect(codeOf(await calls.open(sam, { type: 'programme', id, session: last + 1 }))).toEqual([404, 'item_not_found']);
    expect(roomIn(await calls.open(sam, { type: 'programme', id, session: last }), 201).content).toEqual(PROGRAMME.sessions[last]);
  });

  it('refuses a recipe, one that is not there, one of a friend’s they did not share, and any workout in the body', async () => {
    const { calls, h, sam, rest: [bob] } = await room(['Bob']);
    const kept = async (content: object) => (await call(h, sam, 'POST', '/v1/book', { content })).json<{ item: { id: string } }>().item.id;
    const [recipe, workout] = [await kept(RECIPE), await kept(WORKOUT)];
    for (const [who, source] of [
      [sam, { type: 'book', id: recipe }],
      [bob, { type: 'book', id: workout }],
      [sam, { type: 'library', id: 'trainer-no-such-workout' }],
      [sam, { type: 'library', id: 'app-tray-bake' }],
    ] as const) expect(codeOf(await calls.open(who, source)), JSON.stringify(source)).toEqual([404, 'item_not_found']);
    expect((await call(h, sam, 'PUT', `/v1/book/${workout}/share`)).statusCode).toBeLessThan(300);
    for (const body of [{ type: 'typed', content: WORKOUT }, { ...LEGS, content: WORKOUT }]) expect(codeOf(await calls.open(sam, body))).toEqual([400, 'invalid_request']);
    expect(roomIn(await calls.open(bob, { type: 'book', id: workout }), 201).content).toEqual(WORKOUT);
    took(await calls.leaves(bob, (await roomFor(calls, bob))?.id ?? ''));
    expect((await block(h, sam, bob.memberId)).statusCode).toBe(204);
    expect(codeOf(await calls.open(bob, { type: 'book', id: workout }))).toEqual([404, 'item_not_found']);
  });

  it('keeps the workout as it was: a change to the book after it is opened does not change the room', async () => {
    const { calls, h, sam } = await room([]);
    const { id } = (await call(h, sam, 'POST', '/v1/book', { content: WORKOUT })).json<{ item: { id: string } }>().item;
    roomIn(await calls.open(sam, { type: 'book', id }), 201);
    expect((await call(h, sam, 'DELETE', `/v1/book/${id}`)).statusCode).toBe(204);
    expect((await roomFor(calls, sam))?.content).toEqual(WORKOUT);
  });

  it('needs the group named when the person is in several, and is that group’s alone', async () => {
    const h = await harness(db, ROOMY);
    const calls = roomCalls(h.request);
    const { sam, cat, ana, lisbon, madrid } = await twoGroups(h);
    await agreedToShared(h, ana);
    expect(codeOf(await calls.open(ana))).toEqual([400, 'group_needed']);
    expect(codeOf(await calls.open(ana, LEGS, '?group=nonsense'))).toEqual([400, 'invalid_request']);
    const { id } = roomIn(await calls.open(ana, LEGS, `?group=${madrid.id}`), 201);
    expect([(await roomFor(calls, cat))?.id, await roomFor(calls, sam), await todayFor(h, sam)]).toEqual([id, null, null]);
    expect([await roomFor(calls, ana), (await roomFor(calls, ana, `?group=${madrid.id}`))?.id]).toEqual([null, id]);
    // one room at a time, across all their groups; and a room elsewhere they cannot join is not shown
    expect(codeOf(await calls.open(ana, LEGS, `?group=${lisbon.id}`))).toEqual([409, 'already_open']);
    await agreedToShared(h, sam);
    const lisbons = roomIn(await calls.open(sam), 201);
    expect([await roomFor(calls, ana), await todayFor(h, ana, `?group=${lisbon.id}`)]).toEqual([null, null]);
    expect(codeOf(await calls.join(ana, lisbons.id))).toEqual([409, 'already_open']);
    expect((await call(h, ana, 'POST', inGroup('/v1/groups/current/leave', madrid))).statusCode).toBe(204);
    expect((await roomFor(calls, ana))?.id).toBe(lisbons.id);
    roomIn(await calls.join(ana, lisbons.id), 200);
  });

  it('needs a group, and the wording 2027-06 to open and to join but nothing more', async () => {
    const h = await harness(db, ROOMY);
    const calls = roomCalls(h.request);
    const { sam } = await mates(h, []);
    const ann = await joinsNow(h, sam, 'Ann');
    const alone = await consented(h, 'Alone');
    expect(codeOf(await calls.open(alone))).toEqual([403, 'shared_consent_required']);
    await agreedToShared(h, alone);
    expect(codeOf(await calls.open(alone))).toEqual([404, 'no_group']);
    expect(codeOf(await calls.now(alone))).toEqual([404, 'no_group']);
    const { id } = roomIn(await calls.open(sam), 201);
    expect([codeOf(await calls.open(ann)), codeOf(await calls.join(ann, id))]).toEqual([[403, 'shared_consent_required'], [403, 'shared_consent_required']]);
    expect((await roomFor(calls, ann))?.id).toBe(id);
    took(await calls.leaves(ann, id));
    expect(codeOf(await calls.start(ann, id))).toEqual([403, 'not_yours']);
    expect(codeOf(await calls.says(ann, id, 'going', 1))).toEqual([404, 'not_found']);
  });
});

describe('joining and leaving', () => {
  it('is the same again for someone in it; someone who left joins again from the first move, last in the list', async () => {
    const { h, calls, sam, rest: [bob, ann] } = await room(['Bob', 'Ann']);
    const id = await begun(h, calls, sam, bob, ann);
    took(await calls.says(bob, id, 'going', 4));
    expect(peopleIn(roomIn(await calls.join(bob, id), 200))).toEqual(['Sam in 0', 'Bob going 4', 'Ann in 0']);
    took(await calls.leaves(bob, id));
    took(await calls.leaves(bob, id));
    expect(peopleIn(await roomFor(calls, ann))).toEqual(['Sam in 0', 'Ann in 0']);
    expect(codeOf(await calls.says(bob, id, 'going', 5))[0]).toBe(429); // its own limit comes first
    later(h, SECOND);
    expect(codeOf(await calls.says(bob, id, 'going', 5))).toEqual([404, 'not_found']);
    expect(peopleIn(roomIn(await calls.join(bob, id), 200))).toEqual(['Sam in 0', 'Ann in 0', 'Bob in 0']);
  });

  it('is open for ten minutes after the start, the late one’s minutes counting from when they joined; then 409 too_late', async () => {
    const { h, calls, sam, rest: [bob, ann] } = await room(['Bob', 'Ann']);
    const id = await begun(h, calls, sam);
    later(h, 10 * MINUTE - 1);
    roomIn(await calls.join(bob, id), 200);
    later(h, 1);
    expect(codeOf(await calls.join(ann, id))).toEqual([409, 'too_late']);
    expect([await roomFor(calls, ann), await todayFor(h, ann)]).toEqual([null, null]);
    expect(peopleIn(roomIn(await calls.join(bob, id), 200))).toEqual(['Sam in 0', 'Bob in 0']);
    later(h, 7 * MINUTE);
    took(await calls.says(bob, id, 'done', 3));
    expect((await roomFor(calls, sam))?.people[1]).toMatchObject({ state: 'done', minutes: 7 });
  });

  it('holds a person to one room, until they have finished, stopped or left it', async () => {
    const { h, calls, sam, rest: [bob, ann] } = await room(['Bob', 'Ann']);
    const first = await begun(h, calls, sam, bob);
    expect(codeOf(await calls.open(bob))).toEqual([409, 'already_open']);
    const second = roomIn(await calls.open(ann), 201).id;
    expect(codeOf(await calls.join(bob, second))).toEqual([409, 'already_open']);
    expect([(await roomFor(calls, bob))?.id, (await todayFor(h, bob))?.id]).toEqual([first, first]);
    took(await calls.says(bob, first, 'stopped', 2));
    expect([(await roomFor(calls, bob))?.id, (await todayFor(h, bob))?.id]).toEqual([first, second]);
    roomIn(await calls.join(bob, second), 200);
    expect([(await roomFor(calls, bob))?.id, (await todayFor(h, bob))?.id]).toEqual([second, second]);
  });

  it('answers someone who has finished the room they did until it is over, they leave it or they are in another', async () => {
    const { h, calls, sam, rest: [bob, ann] } = await room(['Bob', 'Ann']);
    const first = await begun(h, calls, sam, bob);
    took(await calls.says(bob, first, 'done', 3));
    const second = roomIn(await calls.open(ann), 201).id;
    later(h, 11 * MINUTE);
    took(await calls.says(sam, first, 'going', 2));
    // Sam's later moves still reach Bob, for who did it, though there is a newer room to join
    expect((await roomFor(calls, bob))?.id).toBe(first);
    expect(peopleIn(await roomFor(calls, bob))).toEqual(['Sam going 2', 'Bob done 3']);
    took(await calls.leaves(bob, first));
    expect((await roomFor(calls, bob))?.id).toBe(second);
  });

  it('gives the one they open next once they have finished, and the newer one while it is not over', async () => {
    const { h, calls, sam, rest: [bob] } = await room(['Bob']);
    const first = await begun(h, calls, sam, bob);
    took(await calls.says(bob, first, 'done', 3));
    later(h, SECOND);
    const second = roomIn(await calls.open(bob), 201).id;
    expect((await roomFor(calls, bob))?.id).toBe(second);
    took(await calls.start(bob, second));
    later(h, 6 * SECOND);
    took(await calls.says(bob, second, 'done', 3));
    expect((await roomFor(calls, bob))?.id).toBe(second);
    expect((await roomFor(calls, sam))?.id).toBe(first);
  });

  it('an id that is no UUID is 400, a body with anything in it is 400, and a room that is not there is 404', async () => {
    const { calls, h, sam } = await room([]);
    const { id } = roomIn(await calls.open(sam), 201);
    for (const go of [calls.join, calls.start, calls.leaves, calls.live] as const) {
      expect(codeOf(await go(sam, 'x'))).toEqual([400, 'invalid_request']);
      expect(codeOf(await go(sam, '5b0f2c1e-0000-4000-8000-000000000010'))).toEqual([404, 'not_found']);
    }
    for (const path of ['join', 'start', 'leave']) expect(codeOf(await call(h, sam, 'POST', `/v1/together/${id}/${path}`, { now: true }))).toEqual([400, 'invalid_request']);
    expect((await call(h, sam, 'POST', `/v1/together/${id}/start`, {})).statusCode).toBe(204);
  });
});

describe('the start', () => {
  it('is five seconds on, set once, by the one who opened it and nobody else', async () => {
    const { h, calls, sam, rest: [bob] } = await room(['Bob']);
    const { id } = roomIn(await calls.open(sam), 201);
    roomIn(await calls.join(bob, id), 200);
    expect(codeOf(await calls.start(bob, id))).toEqual([403, 'not_yours']);
    const startsAt = new Date(h.clock.now.getTime() + 5 * SECOND).toISOString();
    took(await calls.start(sam, id));
    later(h, 2 * SECOND);
    took(await calls.start(sam, id));
    expect(await roomFor(calls, bob)).toMatchObject({ state: 'going', startsAt, now: h.clock.now.toISOString() });
    expect(await todayFor(h, bob)).toMatchObject({ id, state: 'going' });
  });

  it('passes to whoever joined earliest when the one who opened it leaves the room, the group or everything', async () => {
    const { h, calls, sam, rest: [bob, ann, cat] } = await room(['Bob', 'Ann', 'Cat']);
    const { id } = roomIn(await calls.open(sam), 201);
    for (const who of [bob, ann, cat]) {
      later(h, SECOND);
      roomIn(await calls.join(who, id), 200);
    }
    const by = async () => (await roomFor(calls, cat))?.by?.displayName;
    expect(await by()).toBe('Sam');
    took(await calls.leaves(sam, id));
    expect(await by()).toBe('Bob');
    later(h, SECOND);
    roomIn(await calls.join(sam, id), 200); // back in it, and last
    expect([await by(), codeOf(await calls.start(sam, id))]).toEqual(['Bob', [403, 'not_yours']]);
    expect((await leave(h, bob)).statusCode).toBe(204);
    expect(await by()).toBe('Ann');
    expect((await deleteAll(h, ann)).statusCode).toBe(204);
    expect([await by(), peopleIn(await roomFor(calls, cat))]).toEqual(['Cat', ['Cat in 0', 'Sam in 0']]);
    took(await calls.start(cat, id));
    expect((await roomFor(calls, sam))?.state).toBe('going');
  });
});

describe('progress', () => {
  it('counts nothing before startsAt, and from it on', async () => {
    const { h, calls, sam } = await room([]);
    const { id } = roomIn(await calls.open(sam), 201);
    took(await calls.says(sam, id, 'going', 1));
    took(await calls.start(sam, id));
    later(h, 5 * SECOND - 1);
    took(await calls.says(sam, id, 'done', 1));
    expect(peopleIn(await roomFor(calls, sam))).toEqual(['Sam in 0']);
    later(h, SECOND);
    took(await calls.says(sam, id, 'going', 1));
    expect(peopleIn(await roomFor(calls, sam))).toEqual(['Sam going 1']);
  });

  it('is taken once a second a person, past it 429 with Retry-After, and never from the limit on writes', async () => {
    const h = await harness(db, { tuning: { personBurst: 1000, writeBurst: 200, writeRefillMs: HOUR } });
    const { sam, rest: [bob] } = await mates(h, ['Bob']);
    const calls = roomCalls(h.request);
    const id = await begun(h, calls, sam, bob);
    took(await calls.says(sam, id, 'going', 1));
    const refused = await calls.says(sam, id, 'going', 2);
    expect([codeOf(refused), refused.headers['retry-after']]).toEqual([[429, 'limit_reached'], '1']);
    took(await calls.says(bob, id, 'going', 1));
    later(h, SECOND - 1);
    expect((await calls.says(sam, id, 'going', 2)).statusCode).toBe(429);
    later(h, 1);
    took(await calls.says(sam, id, 'going', 2));
    for (let step = 0; step < 250; step += 1) {
      later(h, SECOND);
      took(await calls.says(sam, id, 'going', step % 4));
    }
    took(await calls.leaves(sam, id));
  });

  it('takes a step from 0 to the last and no further, and may go back', async () => {
    const { h, calls, sam } = await room([]);
    const id = await begun(h, calls, sam);
    const steps = (await roomFor(calls, sam))?.people[0]?.steps ?? 0;
    for (const [step, status] of [[steps, 204], [steps + 1, 400], [361, 400], [0, 204], [3, 204], [2, 204]] as const) {
      later(h, SECOND);
      expect((await calls.says(sam, id, 'going', step)).statusCode, String(step)).toBe(status);
    }
    later(h, SECOND);
    expect((await calls.says(sam, id, 'in', 2)).statusCode).toBe(400);
    expect(peopleIn(await roomFor(calls, sam))).toEqual(['Sam going 2']);
  });

  it.each(['done', 'stopped'])('%s is for good, and its minutes leave out a pause', async (last) => {
    const { h, calls, sam, rest: [bob] } = await room(['Bob']);
    const id = await begun(h, calls, sam, bob);
    for (const [state, minutes] of [['going', 1], ['paused', 4], ['going', 3], [last, 2], ['going', 1], [last === 'done' ? 'stopped' : 'done', 1]] as const) {
      later(h, minutes * MINUTE);
      took(await calls.says(sam, id, state, 2));
    }
    expect((await roomFor(calls, bob))?.people[0]).toMatchObject({ state: last, step: 2, minutes: last === 'done' ? 7 : null });
  });
});
