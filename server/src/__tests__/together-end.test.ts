// The end of a room through the real app (docs/api.md, "When a room closes" and "At the end"; PRD-009
// US-903): each of its times a moment before and at it, read right before any job has run; the one line in
// the chat, with who finished in the order they did; and its rows deleted a day after, the line staying.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { leave, timeline } from './support/actions.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import {
  begun, HOUR, later, mates, MINUTE, roomCalls, roomFor, roomIn, ROOMY, SECOND, todayFor, took, type RoomCalls,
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

const codeOf = (answer: Parameters<typeof errorOf>[0]): [number, string] => [answer.statusCode, errorOf(answer).code];
const togetherLines = async (h: Harness, who: Parameters<typeof timeline>[1]) =>
  (await timeline(h, who)).items.filter((item) => item.type === 'together').map((item) => item.data as { title: string; people: { displayName: string }[] });
const namesIn = (line: Readonly<{ people: readonly { displayName: string }[] }> | undefined): string[] => (line?.people ?? []).map((one) => one.displayName);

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
