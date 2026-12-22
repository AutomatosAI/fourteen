// Train together through the real app (docs/api.md; PRD-009 US-903): a room opened with a workout the server
// reads itself, joined, started, followed and left; each time limit a moment before and at it; the consent
// it needs; who starts it when the one who opened it goes; its end, its line, and its rows a day after.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { WORKOUT, RECIPE } from '../book/__tests__/support/fixtures.js';
import { PROGRAMME } from '../drafts/__tests__/support/ahead.js';
import { stepsOf } from '../together/schemas.js';
import { deleteAll, leave, pushedTo, timeline } from './support/actions.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import { agreedToMore, consented } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import {
  agreedToShared, begun, HOUR, later, LEGS, mates, MINUTE, peopleIn, roomCalls, roomFor, roomIn, ROOMY, SECOND, todayFor, took, type RoomCalls,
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
const togetherLines = async (h: Harness, who: Parameters<typeof timeline>[1]) =>
  (await timeline(h, who)).items.filter((item) => item.type === 'together').map((item) => item.data as { title: string; people: { displayName: string }[] });
const namesIn = (line: Readonly<{ people: readonly { displayName: string }[] }> | undefined): string[] => (line?.people ?? []).map((one) => one.displayName);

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

  it('takes one of the caller’s own book, with no check-in to offer and its writer if it has one', async () => {
    const { calls, h, sam } = await room([]);
    const { id } = (await call(h, sam, 'POST', '/v1/book', { content: WORKOUT })).json<{ item: { id: string } }>().item;
    expect(roomIn(await calls.open(sam, { type: 'book', id }), 201)).toMatchObject({ content: WORKOUT, writer: null, checkIn: null });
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

/** What `calls` shows of the room to someone in it: its state, or the 404. */
const stands = async (calls: RoomCalls, who: Parameters<RoomCalls['join']>[0], id: string): Promise<string> => {
  const answer = await calls.join(who, id);
  return answer.statusCode === 200 ? roomIn(answer, 200).state : errorOf(answer).code;
};

describe('the end of a room', () => {
  it('one nobody starts closes at 15 minutes, before any job has run, and is never shown again', async () => {
    const { h, calls, sam, rest: [bob] } = await room(['Bob']);
    const { id } = roomIn(await calls.open(sam), 201);
    later(h, 15 * MINUTE - 1);
    expect([await stands(calls, sam, id), (await todayFor(h, bob))?.id]).toEqual(['waiting', id]);
    later(h, 1);
    expect([await stands(calls, sam, id), await roomFor(calls, sam), await todayFor(h, sam), codeOf(await calls.start(sam, id))]).toEqual(['not_found', null, null, [404, 'not_found']]);
    roomIn(await calls.open(sam), 201); // and it no longer holds them
    await h.jobs();
    expect(await togetherLines(h, sam)).toEqual([]);
  });

  it('a started one is over at 3 hours, whoever is still going, and names who finished', async () => {
    const { h, calls, sam, rest: [bob, ann] } = await room(['Bob', 'Ann']);
    const id = await begun(h, calls, sam, bob, ann);
    later(h, 20 * MINUTE);
    took(await calls.says(ann, id, 'done', 3));
    later(h, SECOND);
    took(await calls.says(sam, id, 'done', 3));
    later(h, 2 * HOUR + 40 * MINUTE - SECOND - 1);
    expect(await stands(calls, bob, id)).toBe('going');
    later(h, 1);
    expect(codeOf(await calls.says(bob, id, 'done', 3))).toEqual([404, 'not_found']);
    expect(await roomFor(calls, bob)).toMatchObject({ id, state: 'over' });
    expect(await togetherLines(h, bob)).toEqual([]);
    await h.jobs();
    const [line, ...more] = await togetherLines(h, bob);
    expect([namesIn(line), more]).toEqual([['Ann', 'Sam'], []]);
  });

  it('is over ten minutes after the start when all have finished sooner, then shown for an hour to who was in it', async () => {
    const { h, calls, sam, rest: [bob, ann] } = await room(['Bob', 'Ann']);
    const id = await begun(h, calls, sam, bob);
    later(h, 5 * MINUTE);
    took(await calls.says(sam, id, 'done', 3));
    took(await calls.says(bob, id, 'done', 3));
    later(h, 5 * MINUTE - 1);
    expect(await stands(calls, sam, id)).toBe('going');
    later(h, 1);
    expect([await stands(calls, sam, id), codeOf(await calls.join(ann, id)), await roomFor(calls, ann)]).toEqual(['not_found', [404, 'not_found'], null]);
    expect(await todayFor(h, sam)).toBeNull();
    expect((await roomFor(calls, sam))?.people.map((one) => one.minutes)).toEqual([5, 5]);
    await h.jobs();
    later(h, HOUR - 1);
    expect((await roomFor(calls, bob))?.state).toBe('over');
    later(h, 1);
    expect(await roomFor(calls, bob)).toBeNull();
  });

  it('is over at once with the last to finish after ten minutes, and its line is there with no job', async () => {
    const { h, calls, sam, rest: [bob, ann] } = await room(['Bob', 'Ann']);
    const id = await begun(h, calls, sam, bob, ann);
    later(h, 21 * MINUTE);
    took(await calls.says(bob, id, 'done', 3));
    took(await calls.says(ann, id, 'stopped', 1));
    expect(await togetherLines(h, sam)).toEqual([]);
    later(h, MINUTE);
    took(await calls.says(sam, id, 'done', 3));
    const title = (await roomFor(calls, sam))?.content.title;
    const lines = await togetherLines(h, ann);
    expect(lines).toEqual([{ title, people: [{ memberId: bob.memberId, displayName: 'Bob', you: false }, { memberId: sam.memberId, displayName: 'Sam', you: false }] }]);
    await h.jobs();
    expect(await togetherLines(h, ann)).toHaveLength(1);
  });

  it('is over when the last one still going leaves it, and leaves them out of the line; with one finished there is none', async () => {
    const { h, calls, sam, rest: [bob, ann] } = await room(['Bob', 'Ann']);
    const id = await begun(h, calls, sam, bob, ann);
    later(h, 2 * HOUR);
    for (const who of [sam, bob] as const) took(await calls.says(who, id, 'done', 3));
    later(h, MINUTE);
    took(await calls.leaves(ann, id));
    expect([(await roomFor(calls, sam))?.state, await roomFor(calls, ann)]).toEqual(['over', null]);
    expect(namesIn((await togetherLines(h, ann))[0])).toEqual(['Sam', 'Bob']);
    const next = await begun(h, calls, sam, bob);
    later(h, 12 * MINUTE);
    took(await calls.says(sam, next, 'done', 3));
    took(await calls.leaves(bob, next));
    expect([(await roomFor(calls, sam))?.state, (await togetherLines(h, sam)).length]).toEqual(['over', 1]);
  });

  it('is over at once when nobody is left in it, by leaving it or the group', async () => {
    const { h, calls, sam, rest: [bob] } = await room(['Bob']);
    const { id } = roomIn(await calls.open(sam), 201);
    took(await calls.leaves(sam, id));
    expect([await roomFor(calls, bob), codeOf(await calls.join(bob, id))]).toEqual([null, [404, 'not_found']]);
    const next = roomIn(await calls.open(bob), 201).id;
    expect((await leave(h, bob)).statusCode).toBe(204);
    expect([await roomFor(calls, sam), codeOf(await calls.join(sam, next))]).toEqual([null, [404, 'not_found']]);
    await h.jobs();
    expect((await db.query(`SELECT 1 FROM together_rooms WHERE state <> 'over'`)).rows).toEqual([]);
  });

  it('goes a day after it was over, everyone’s progress with it, and not a moment before; its line stays', async () => {
    const { h, calls, sam, rest: [bob] } = await room(['Bob']);
    const id = await begun(h, calls, sam, bob);
    later(h, 20 * MINUTE);
    for (const who of [sam, bob]) took(await calls.says(who, id, 'done', 3));
    const rows = async () => Promise.all(['together_rooms', 'together_people'].map(async (table) => (await db.query(`SELECT 1 FROM ${table}`)).rows.length));
    later(h, 24 * HOUR - 1);
    await h.jobs();
    expect(await rows()).toEqual([1, 2]);
    later(h, 1);
    await h.jobs();
    expect(await rows()).toEqual([0, 0]);
    expect(await togetherLines(h, sam)).toHaveLength(1);
  });
});
