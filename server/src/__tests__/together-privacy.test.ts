// Who sees whom in a room (docs/api.md, "Train together"; PRD-009 US-903), through the real app: a block
// either way with whoever opened it, or whoever starts it now, hides the room on every route, in the list,
// on Today, from the push, from a report and from the stream; a block between two others in it hides each
// from the other and nothing else; someone outside the group, removed from it or gone has no room at all;
// and a person who keeps their check-ins private is seen in the room they joined and left out of the line.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { WORKOUT } from '../book/__tests__/support/fixtures.js';
import { block, deleteAll, leave, pushedTo, putNotifications, putSharing, removeMember, report, timeline } from './support/actions.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import { consented, startGroup, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { call } from './support/several.js';
import {
  agreedToShared, begun, later, mates, MINUTE, peopleIn, roomCalls, roomFor, roomIn, ROOMY, SECOND, todayFor, took, type RoomCalls,
} from './support/rooms.js';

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

const complain = (h: Harness, who: Someone, id: string) => report(h, who, { target: { type: 'together', id }, reason: 'offensive' });

/** Every way the room could reach someone it is hidden from: each is as if it were not there. */
async function hasNoRoom(h: Harness, calls: RoomCalls, who: Someone, id: string): Promise<void> {
  expect(await roomFor(calls, who)).toBeNull();
  expect(await todayFor(h, who)).toBeNull();
  await isRefused(h, calls, who, id);
}

/** Every route with the room's id: 404, the same as for a room that is not there. */
async function isRefused(h: Harness, calls: RoomCalls, who: Someone, id: string): Promise<void> {
  later(h, SECOND);
  const none = '5b0f2c1e-0000-4000-8000-000000000010';
  for (const [name, ask] of [
    ['join', calls.join],
    ['start', calls.start],
    ['progress', (one: Someone, room: string) => calls.says(one, room, 'going', 1)],
    ['leave', calls.leaves],
    ['live', calls.live],
  ] as const) {
    const answer = await ask(who, id);
    expect([name, answer.statusCode, errorOf(answer).code]).toEqual([name, 404, 'not_found']);
    if (name === 'progress') later(h, SECOND);
    expect(errorOf(await ask(who, none)).message).toBe(errorOf(answer).message);
  }
  expect((await complain(h, who, id)).statusCode).toBe(404);
}

const WAYS = ['the reader blocked them', 'they blocked the reader'] as const;

describe('a block with whoever opened the room', () => {
  it.each(WAYS)('%s: no push, no room, no Today, 404 on every route, and the rest see it as before', async (way) => {
    const { h, calls, sam, rest: [bob, ann] } = await room(['Bob', 'Ann']);
    expect((await (way === WAYS[0] ? block(h, bob, sam.memberId) : block(h, sam, bob.memberId))).statusCode).toBe(204);
    const { id } = roomIn(await calls.open(sam), 201);
    await h.idle();
    expect([pushedTo(h, bob.push), pushedTo(h, ann.push).length]).toEqual([[], 1]);
    await hasNoRoom(h, calls, bob, id);
    expect((await todayFor(h, ann))?.id).toBe(id);
    roomIn(await calls.join(ann, id), 200);
    took(await calls.start(sam, id));
    await hasNoRoom(h, calls, bob, id);
    // Sam goes and Ann starts it: Sam still opened it, so it is still not there for Bob
    took(await calls.leaves(sam, id));
    await hasNoRoom(h, calls, bob, id);
  });

  it.each(WAYS)('%s, with whoever has their place: hidden from the moment the place passes on', async (way) => {
    const { h, calls, sam, rest: [bob, ann] } = await room(['Bob', 'Ann']);
    expect((await (way === WAYS[0] ? block(h, bob, ann.memberId) : block(h, ann, bob.memberId))).statusCode).toBe(204);
    const { id } = roomIn(await calls.open(sam), 201);
    roomIn(await calls.join(ann, id), 200);
    expect([(await roomFor(calls, bob))?.id, peopleIn(await roomFor(calls, bob))]).toEqual([id, ['Sam in 0']]);
    took(await calls.leaves(sam, id));
    await hasNoRoom(h, calls, bob, id);
  });
});

describe('a workout that is someone’s own words', () => {
  const OWN = { ...WORKOUT, title: 'Cat’s own circuit' };

  /** Cat shares a workout to the group's book, and it is opened by someone else. */
  async function shared() {
    const made = await room(['Bob', 'Ann', 'Cat']);
    const { h, rest: [, , cat] } = made;
    const { id } = (await call(h, cat, 'POST', '/v1/book', { content: OWN })).json<{ item: { id: string } }>().item;
    expect((await call(h, cat, 'PUT', `/v1/book/${id}/share`)).statusCode).toBeLessThan(300);
    return { ...made, source: { type: 'book', id } };
  }
  const lines = async (h: Harness, who: Someone) => (await timeline(h, who)).items.filter((item) => item.type === 'together');
  const mark = async (h: Harness, who: Someone) => (await call(h, who, 'GET', '/v1/me')).json<{ groups: { mark: string }[] }>().groups[0]?.mark;

  it.each(WAYS)('%s: a room with it is hidden from someone apart from whoever shared it, its push, line and mark too', async (way) => {
    const { h, calls, sam, rest: [bob, ann, cat], source } = await shared();
    expect((await (way === WAYS[0] ? block(h, bob, cat.memberId) : block(h, cat, bob.memberId))).statusCode).toBe(204);
    const { id } = roomIn(await calls.open(sam, source), 201);
    await h.idle();
    expect([pushedTo(h, bob.push), pushedTo(h, ann.push)]).toEqual([[], ['Sam is about to start a workout. Join in?']]);
    await hasNoRoom(h, calls, bob, id);
    expect((await todayFor(h, ann))?.title).toBe(OWN.title);
    roomIn(await calls.join(ann, id), 200);
    took(await calls.start(sam, id));
    later(h, 12 * MINUTE);
    const before = [await mark(h, bob), await mark(h, cat)];
    for (const who of [sam, ann]) took(await calls.says(who, id, 'done', 1));
    expect([(await lines(h, bob)).length, (await lines(h, cat)).length]).toEqual([0, 1]);
    expect(JSON.stringify(await lines(h, cat))).not.toContain('wordsBy');
    expect(await mark(h, bob)).toBe(before[0]);
    expect(await mark(h, cat)).not.toBe(before[1]);
  });

  it('goes from the chat with the one who wrote it, title and all, though two others finished', async () => {
    const { h, calls, sam, rest: [bob, , cat], source } = await shared();
    const finish = async (): Promise<void> => {
      later(h, 12 * MINUTE);
      for (const who of [sam, bob]) took(await calls.says(who, (await roomFor(calls, who))?.id ?? '', 'done', 1));
    };
    const start = async (): Promise<void> => {
      const { id } = roomIn(await calls.open(sam, source), 201);
      roomIn(await calls.join(bob, id), 200);
      took(await calls.start(sam, id));
    };
    await start();
    await finish();
    expect(await lines(h, sam)).toHaveLength(1);
    await start();
    expect((await deleteAll(h, cat)).statusCode).toBe(204);
    await h.idle();
    expect(await lines(h, sam)).toEqual([]);
    await finish(); // the room carries on, and its end writes no line with a title that has gone
    expect(await lines(h, sam)).toEqual([]);
    expect(JSON.stringify((await db.query('SELECT data FROM chat_events')).rows)).not.toContain(OWN.title);
  });
});

describe('a block between two in the same room', () => {
  it.each(WAYS)('%s: each is out of what the other sees, the room goes on, and neither is told', async (way) => {
    const { h, calls, sam, rest: [bob, ann] } = await room(['Bob', 'Ann']);
    const id = await begun(h, calls, sam, bob, ann);
    expect((await (way === WAYS[0] ? block(h, bob, sam.memberId) : block(h, sam, bob.memberId))).statusCode).toBe(204);
    expect(peopleIn(await roomFor(calls, bob))).toEqual(['Bob in 0', 'Ann in 0']);
    expect(peopleIn(await roomFor(calls, sam))).toEqual(['Sam in 0', 'Ann in 0']);
    expect(peopleIn(await roomFor(calls, ann))).toEqual(['Sam in 0', 'Bob in 0', 'Ann in 0']);
    const seen = [await calls.now(bob), await h.request({ method: 'GET', url: '/v1/today', headers: bob.headers })];
    for (const answer of seen) expect(JSON.stringify(answer.json<{ together: unknown }>().together)).not.toContain(sam.memberId);
    expect([(await roomFor(calls, bob))?.by, (await todayFor(h, bob))?.by]).toEqual([null, null]);
    took(await calls.says(bob, id, 'going', 2));
    roomIn(await calls.join(bob, id), 200);
    expect((await complain(h, bob, id)).statusCode).toBe(201);
    // out of it, he cannot come back to it: Sam opened it
    took(await calls.leaves(bob, id));
    await hasNoRoom(h, calls, bob, id);
  });

  it('and each is out of the other’s line, which a reader with fewer than two names left does not have', async () => {
    const { h, calls, sam, rest: [bob, ann] } = await room(['Bob', 'Ann']);
    const id = await begun(h, calls, sam, bob, ann);
    expect((await block(h, bob, sam.memberId)).statusCode).toBe(204);
    later(h, 12 * MINUTE);
    for (const who of [sam, bob, ann]) took(await calls.says(who, id, 'done', 1));
    const names = async (who: Someone) =>
      (await timeline(h, who)).items.filter((item) => item.type === 'together').map((item) => (item.data as { people: { displayName: string }[] }).people.map((one) => one.displayName));
    expect((await names(ann))[0]).toHaveLength(3);
    for (const [who, other] of [[bob, 'Sam'], [sam, 'Bob']] as const) expect((await names(who)).flat()).not.toContain(other);
  });
});

describe('someone who is not in the group', () => {
  it('has no room by its id, whoever they are: in another group, removed, gone, or deleting everything', async () => {
    const { h, calls, sam, rest: [bob, ann] } = await room(['Bob', 'Ann']);
    const zoe = await zoeElsewhere(h);
    const id = await begun(h, calls, sam, bob, ann);
    expect(await roomFor(calls, zoe)).toBeNull();
    await isRefused(h, calls, zoe, id);
    expect((await removeMember(h, sam, bob.memberId)).statusCode).toBe(204);
    await isRefused(h, calls, bob, id);
    expect(errorOf(await calls.now(bob)).code).toBe('no_group');
    expect(peopleIn(await roomFor(calls, sam))).toEqual(['Sam in 0', 'Ann in 0']);
    expect((await leave(h, ann)).statusCode).toBe(204);
    await isRefused(h, calls, ann, id);
    expect(peopleIn(await roomFor(calls, sam))).toEqual(['Sam in 0']);
  });

  it('is out of the line too when they left the group before the end; and a person erased leaves no row', async () => {
    const { h, calls, sam, rest: [bob, ann, cat] } = await room(['Bob', 'Ann', 'Cat']);
    const id = await begun(h, calls, sam, bob, ann, cat);
    later(h, 12 * MINUTE);
    for (const who of [bob, cat, ann]) {
      later(h, SECOND);
      took(await calls.says(who, id, 'done', 1));
    }
    expect((await deleteAll(h, bob)).statusCode).toBe(204);
    later(h, SECOND);
    took(await calls.says(sam, id, 'done', 1));
    const [line] = (await timeline(h, sam)).items.filter((item) => item.type === 'together');
    expect((line?.data as { people: { displayName: string }[] }).people.map((one) => one.displayName)).toEqual(['Cat', 'Ann', 'Sam']);
    expect((await db.query('SELECT 1 FROM together_people WHERE member_id = $1', [bob.memberId])).rows).toEqual([]);
  });
});

/** Someone with a group of their own, agreed to 2027-06. */
async function zoeElsewhere(h: Harness): Promise<Someone> {
  const zoe = await consented(h, 'Zoe');
  await agreedToShared(h, zoe);
  await startGroup(h, zoe);
  return zoe;
}

describe('a person who keeps their check-ins private', () => {
  it('is seen in a room they joined, and only there: the line leaves them out, and is not written for one name', async () => {
    const { h, calls, sam, rest: [bob, ann] } = await room(['Bob', 'Ann']);
    expect((await putSharing(h, bob, { checkIns: false, dryDays: true, tellOnCheckIn: false, tellOnStart: false })).statusCode).toBe(200);
    const id = await begun(h, calls, sam, bob, ann);
    expect(peopleIn(await roomFor(calls, ann))).toEqual(['Sam in 0', 'Bob in 0', 'Ann in 0']);
    later(h, 12 * MINUTE);
    for (const who of [bob, ann, sam]) took(await calls.says(who, id, 'done', 1));
    const lines = async () => (await timeline(h, bob)).items.filter((item) => item.type === 'together').map((item) => JSON.stringify(item.data));
    expect(await lines()).toHaveLength(1);
    expect((await lines())[0]).not.toContain('Bob');
    expect(JSON.stringify((await db.query(`SELECT data FROM chat_events WHERE type = 'together'`)).rows)).not.toContain(bob.memberId);
    const pair = await begun(h, calls, sam, bob);
    later(h, 12 * MINUTE);
    for (const who of [bob, sam]) took(await calls.says(who, pair, 'done', 1));
    expect((await roomFor(calls, bob))?.state).toBe('over');
    expect(await lines()).toHaveLength(1);
  });
});

describe('the push', () => {
  it('goes to the group but the one who opened it and whoever turned training pushes off; joining and starting push nobody', async () => {
    const { h, calls, sam, rest: [bob, ann] } = await room(['Bob', 'Ann']);
    expect((await putNotifications(h, ann, { friendsCheckIns: true, friendsTrainingNow: false, quietHours: null, muted: false })).statusCode).toBe(200);
    await begun(h, calls, sam, bob);
    await h.idle();
    expect([pushedTo(h, sam.push).length, pushedTo(h, bob.push).length, pushedTo(h, ann.push).length]).toEqual([0, 1, 0]);
  });
});

describe('a report of a room’s workout', () => {
  it('keeps the words of the workout and which room, never who opened it; and only for who could read it', async () => {
    const { h, calls, sam, rest: [bob, ann] } = await room(['Bob', 'Ann']);
    const id = await begun(h, calls, sam, bob);
    expect((await complain(h, ann, id)).statusCode).toBe(201);
    const { rows } = await db.query('SELECT author_person_id, words FROM reports WHERE target_id = $1', [id]);
    expect(rows).toHaveLength(1);
    expect((rows[0] as { author_person_id: unknown }).author_person_id).toBeNull();
    expect((rows[0] as { words: string }).words).toContain('legs');
    later(h, 12 * MINUTE);
    for (const who of [sam, bob]) took(await calls.says(who, id, 'done', 1));
    expect([(await complain(h, bob, id)).statusCode, (await complain(h, ann, id)).statusCode]).toEqual([201, 404]);
    later(h, 60 * MINUTE);
    expect((await complain(h, sam, id)).statusCode).toBe(404);
  });
});
