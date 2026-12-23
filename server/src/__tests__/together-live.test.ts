// GET /v1/together/{id}/live through the real app, the database's own notifications and the rooms' hub
// (docs/api.md, "Train together"): `changed` at once and for each thing its own reader would see change,
// nothing about someone a block hides from them, never a name, an id or a word; and it ends at once for a
// person who leaves the room or the group, is removed, or deletes everything, and for all when it is over.

import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { block, deleteAll, leave, removeMember } from './support/actions.js';
import { harness, type Harness } from './support/harness.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import {
  begun, HOUR, later, listensToRooms, mates, MINUTE, peopleIn, roomCalls, roomFor, roomIn, ROOMY, SECOND, secondServer, settle, timesChanged, took, watches,
  type Mate, type RoomCalls,
} from './support/rooms.js';
import type { RoomsHub } from '../live/index.js';

let db: TestDb;
let stops: (() => Promise<void>)[] = [];

beforeAll(async () => {
  db = await testDb();
});
afterEach(async () => {
  for (const stop of stops) await stop();
  stops = [];
});
afterAll(() => db.close());

const roomsOf = (h: Harness): RoomsHub => {
  if (h.deps.live === undefined) throw new Error('The harness has no live hubs.');
  return h.deps.live.rooms;
};

async function live<const N extends readonly string[]>(names: N) {
  const h = await harness(db, ROOMY);
  const { sam, rest } = await mates(h, names);
  stops = [...stops, await listensToRooms(db, h.deps)];
  return { h, calls: roomCalls(h.request), rooms: roomsOf(h), sam, rest };
}

describe('what a room’s stream says', () => {
  it('is `changed` as it opens and for a join, a start, a move and a finish; nothing for what changes nothing', async () => {
    const { h, calls, rooms, sam, rest: [bob] } = await live(['Bob']);
    const { id } = roomIn(await calls.open(sam), 201);
    const { ended } = await watches(calls, rooms, sam, id);
    roomIn(await calls.join(bob, id), 200);
    await settle();
    took(await calls.start(sam, id));
    await settle();
    took(await calls.start(sam, id)); // the same start again
    took(await calls.says(bob, id, 'going', 1)); // before it begins
    await settle();
    later(h, 5 * SECOND);
    took(await calls.says(bob, id, 'going', 1));
    await settle();
    later(h, SECOND);
    took(await calls.says(bob, id, 'going', 1)); // where he was
    await settle();
    later(h, SECOND);
    took(await calls.says(bob, id, 'done', 2));
    await settle();
    rooms.stop();
    const answer = await ended;
    expect([answer.statusCode, answer.headers['content-type'], answer.headers['cache-control']]).toEqual([200, expect.stringMatching(/^text\/event-stream/), 'no-cache']);
    expect(timesChanged(answer)).toBe(5);
  });

  it('is another server’s news too, and none of another room’s', async () => {
    const { h, calls, sam, rest: [bob, ann] } = await live(['Bob', 'Ann']);
    const second = secondServer(h);
    stops = [...stops, await listensToRooms(db, second.deps)];
    const { id } = roomIn(await calls.open(sam), 201);
    const { ended } = await watches(second.calls, second.rooms, sam, id);
    roomIn(await calls.open(ann), 201);
    await settle();
    roomIn(await calls.join(bob, id), 200);
    await settle();
    second.rooms.stop();
    expect(timesChanged(await ended)).toBe(2);
  });

  it('says nothing of someone the reader blocked or who blocked them, and all of it to the rest', async () => {
    const { h, calls, rooms, sam, rest: [bob, ann, cat] } = await live(['Bob', 'Ann', 'Cat']);
    expect((await block(h, ann, bob.memberId)).statusCode).toBe(204);
    expect((await block(h, bob, cat.memberId)).statusCode).toBe(204);
    const { id } = roomIn(await calls.open(sam), 201);
    roomIn(await calls.join(bob, id), 200);
    const [bobs, sams] = [await watches(calls, rooms, bob, id), await watches(calls, rooms, sam, id)];
    roomIn(await calls.join(ann, id), 200);
    await settle();
    roomIn(await calls.join(cat, id), 200);
    await settle();
    took(await calls.leaves(ann, id));
    await settle();
    expect(peopleIn(await roomFor(calls, bob))).toEqual(['Sam in 0', 'Bob in 0']);
    rooms.stop();
    expect([timesChanged(await bobs.ended), timesChanged(await sams.ended)]).toEqual([1, 4]);
  });
});

type Ends = Readonly<{ name: string; go: (h: Harness, sam: Mate, bob: Mate, id: string) => Promise<Readonly<{ statusCode: number }>> }>;
const ENDS: readonly Ends[] = [
  { name: 'leaves the room', go: (h, _sam, bob, id) => roomCalls(h.request).leaves(bob, id) },
  { name: 'leaves the group', go: (h, _sam, bob) => leave(h, bob) },
  { name: 'is removed from the group', go: (h, sam, bob) => removeMember(h, sam, bob.memberId) },
  { name: 'deletes everything', go: (h, _sam, bob) => deleteAll(h, bob) },
];

describe('who may hold a room’s stream', () => {
  /** What asking for the stream comes to: a refusal is answered, and one that opens stays open. */
  const asks = (calls: RoomCalls, who: Mate, id: string): Promise<number | 'open'> =>
    Promise.race([calls.live(who, id).then((answer) => answer.statusCode), settle().then(settle).then(() => 'open' as const)]);

  it('is whoever reads the room, joined or not, and nobody else: blocked, or come too late to join it', async () => {
    const { h, calls, sam, rest: [bob, ann, cat] } = await live(['Bob', 'Ann', 'Cat']);
    expect((await block(h, cat, sam.memberId)).statusCode).toBe(204);
    const id = await begun(h, calls, sam, bob);
    for (const [who, status] of [[sam, 'open'], [bob, 'open'], [ann, 'open'], [cat, 404]] as const) {
      expect([who.name, (await roomFor(calls, who))?.id === id, await asks(calls, who, id)]).toEqual([who.name, status === 'open', status]);
    }
    later(h, 10 * MINUTE); // Ann can join it no more, so she reads it no more
    for (const [who, status] of [[bob, 'open'], [ann, 404]] as const) {
      expect([who.name, (await roomFor(calls, who))?.id === id, await asks(calls, who, id)]).toEqual([who.name, status === 'open', status]);
    }
  });

  it('is told no more once it is too late to join, and the rest are', async () => {
    const { h, calls, rooms, sam, rest: [bob, ann] } = await live(['Bob', 'Ann']);
    const id = await begun(h, calls, sam, bob);
    const [anns, bobs] = [await watches(calls, rooms, ann, id), await watches(calls, rooms, bob, id)];
    later(h, 10 * MINUTE);
    took(await calls.says(sam, id, 'going', 2));
    expect(timesChanged(await anns.ended)).toBe(1);
    rooms.stop();
    expect(timesChanged(await bobs.ended)).toBe(2);
  });
});

describe('when a room’s stream ends', () => {
  it.each(ENDS.map((one) => [one.name, one] as const))('a person who %s: theirs at once with not a word more, and nobody else’s', async (_name, { go }) => {
    const { h, calls, rooms, sam, rest: [bob, ann] } = await live(['Bob', 'Ann']);
    const id = await begun(h, calls, sam, bob, ann);
    const [bobs, anns] = [await watches(calls, rooms, bob, id), await watches(calls, rooms, ann, id)];
    expect((await go(h, sam, bob, id)).statusCode).toBe(204);
    expect(timesChanged(await bobs.ended)).toBe(1);
    await settle();
    expect(rooms.size()).toBe(1);
    rooms.stop();
    expect(timesChanged(await anns.ended)).toBe(2);
  });

  it('a member who only watches and is removed: theirs too', async () => {
    const { h, calls, rooms, sam, rest: [bob] } = await live(['Bob']);
    const { id } = roomIn(await calls.open(sam), 201);
    const { ended } = await watches(calls, rooms, bob, id);
    expect((await removeMember(h, sam, bob.memberId)).statusCode).toBe(204);
    expect(timesChanged(await ended)).toBe(1);
  });

  it('the last to finish: everyone’s, after a last `changed`', async () => {
    const { h, calls, rooms, sam, rest: [bob] } = await live(['Bob']);
    const id = await begun(h, calls, sam, bob);
    later(h, 12 * MINUTE);
    took(await calls.says(sam, id, 'done', 2));
    const streams = [await watches(calls, rooms, sam, id), await watches(calls, rooms, bob, id)];
    took(await calls.says(bob, id, 'done', 2));
    expect(await Promise.all(streams.map(async ({ ended }) => timesChanged(await ended)))).toEqual([2, 2]);
    expect(rooms.size()).toBe(0);
  });

  it.each([['nobody started it', false, 15 * MINUTE], ['its longest is up', true, 3 * HOUR]] as const)('%s: the job ends everyone’s', async (_why, started, ms) => {
    const { h, calls, rooms, sam, rest: [bob] } = await live(['Bob']);
    const id = started ? await begun(h, calls, sam, bob) : roomIn(await calls.open(sam), 201).id;
    const streams = [await watches(calls, rooms, sam, id), await watches(calls, rooms, bob, id)];
    later(h, ms - 1);
    await h.jobs();
    await settle();
    expect(rooms.size()).toBe(2);
    later(h, 1);
    await h.jobs();
    expect(await Promise.all(streams.map(async ({ ended }) => timesChanged(await ended)))).toEqual([2, 2]);
  });
});
