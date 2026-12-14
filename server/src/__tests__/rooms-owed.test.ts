// What a group's room in Automatos is owed when members leave (docs/api.md, "Leaving a group"): the
// room's delete when the last member leaves, and the member taken out when one leaves, are written
// in the leave's own transaction and tried at once; a failure stays owed, and the jobs try again,
// further apart each time, until Automatos takes it. A delete answered 404 is done. A call owed for
// 7 days is logged as an error once a day, and never dropped.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { json } from '../automatos/__tests__/support/fake-core.js';
import { leave, postMessage } from './support/actions.js';
import { harness, type Harness } from './support/harness.js';
import type { Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { joinsNow, seasonGroup, setClock } from './support/season.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const START = '2027-01-12T10:00:00Z';
const HOUR_MS = 3_600_000;
/** The jobs' first try, a minute after the route's own (chat/rooms-owed-store.ts OWED_FIRST_RETRY_MS). */
const OWED_FIRST_RETRY_MS = 60_000;
/** A call owed this long is logged as an error once a day (groups/room-work.ts OWED_OVERDUE_MS). */
const OWED_OVERDUE_MS = 7 * 24 * HOUR_MS;

type OwedRow = { kind: string; tries: number };
const owed = async (): Promise<OwedRow[]> => (await db.query('SELECT kind, tries FROM rooms_owed ORDER BY kind')).rows as OwedRow[];
const at = (h: Harness, ms: number): void => setClock(h, new Date(Date.parse(START) + ms).toISOString());
const failing = (h: Harness, status = 503): void => h.core.answerWith(() => Promise.resolve(json(status, {})));
const logged = (h: Harness, event: string): number => h.logs.filter((line) => line.includes(`"event":"${event}"`)).length;

/** Sam alone in a group whose room Automatos holds (made by a post). */
async function samWithARoom(h: Harness): Promise<Someone> {
  setClock(h, START);
  const { sam } = await seasonGroup(h);
  expect((await postMessage(h, sam, { text: 'Morning' })).statusCode).toBe(201);
  await h.idle();
  expect(h.core.world.rooms.size).toBe(1);
  return sam;
}

async function lastLeavesWhileAutomatosFails(h: Harness, status = 503): Promise<void> {
  const sam = await samWithARoom(h);
  failing(h, status);
  expect((await leave(h, sam)).statusCode).toBe(204);
  await h.idle();
}

describe("the room's delete when the last member leaves", () => {
  it('is kept owed when it fails, tried again by the job, and the row goes once it succeeds', async () => {
    const h = await harness(db);
    await lastLeavesWhileAutomatosFails(h);
    expect(h.core.world.rooms.size).toBe(1);
    expect((await db.query('SELECT 1 FROM groups')).rows).toEqual([]);
    expect(await owed()).toEqual([{ kind: 'delete', tries: 0 }]);
    await h.jobs();
    expect(await owed()).toEqual([{ kind: 'delete', tries: 0 }]);
    at(h, OWED_FIRST_RETRY_MS);
    await h.jobs();
    expect(await owed()).toEqual([{ kind: 'delete', tries: 1 }]);
    h.core.answerAsCore();
    at(h, OWED_FIRST_RETRY_MS + 1000);
    await h.jobs();
    expect(await owed()).toEqual([{ kind: 'delete', tries: 1 }]);
    at(h, 3 * OWED_FIRST_RETRY_MS);
    await h.jobs();
    expect(h.core.world.rooms.size).toBe(0);
    expect(await owed()).toEqual([]);
  });

  it('counts a 404 as done, at once and from the job', async () => {
    const now = await harness(db);
    await lastLeavesWhileAutomatosFails(now, 404);
    expect(await owed()).toEqual([]);
    const later = await harness(db);
    await lastLeavesWhileAutomatosFails(later);
    failing(later, 404);
    at(later, OWED_FIRST_RETRY_MS);
    await later.jobs();
    expect(await owed()).toEqual([]);
  });

  it('logs a delete still owed after 7 days as an error once a day, and keeps it', async () => {
    const h = await harness(db);
    await lastLeavesWhileAutomatosFails(h);
    at(h, OWED_OVERDUE_MS - HOUR_MS);
    await h.jobs();
    expect(logged(h, 'room.owed_overdue')).toBe(0);
    at(h, OWED_OVERDUE_MS + HOUR_MS);
    await h.jobs();
    expect(logged(h, 'room.owed_overdue')).toBe(1);
    expect(h.logs.find((line) => line.includes('room.owed_overdue'))).toContain('"level":"error"');
    at(h, OWED_OVERDUE_MS + 3 * HOUR_MS);
    await h.jobs();
    expect(logged(h, 'room.owed_overdue')).toBe(1);
    at(h, OWED_OVERDUE_MS + 26 * HOUR_MS);
    await h.jobs();
    expect(logged(h, 'room.owed_overdue')).toBe(2);
    expect(await owed()).toHaveLength(1);
  });
});

describe('the member taken out of the room when one leaves', () => {
  it('is kept owed when it fails, and the job takes them out', async () => {
    const h = await harness(db);
    const sam = await samWithARoom(h);
    const ana = await joinsNow(h, sam, 'Ana');
    expect((await postMessage(h, ana, { text: 'Hello' })).statusCode).toBe(201);
    await h.idle();
    const inRoom = (): string[] => [...h.core.world.rooms.values()].flatMap((room) => room.members.map((member) => member.id));
    expect(inRoom()).toContain(ana.id);
    failing(h);
    expect((await leave(h, ana)).statusCode).toBe(204);
    await h.idle();
    expect(inRoom()).toContain(ana.id);
    expect(await owed()).toEqual([{ kind: 'sync', tries: 0 }]);
    h.core.answerAsCore();
    at(h, OWED_FIRST_RETRY_MS);
    await h.jobs();
    expect(inRoom()).not.toContain(ana.id);
    expect(await owed()).toEqual([]);
  });
});
