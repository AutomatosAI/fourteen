// Leaving a group and delete all, for PRD-009's records (docs/api.md, "Leaving a group" and "Delete all
// my data"): out of the room at once, the week's dinners they shared and the things they added gone,
// their ticks kept with nobody's name, and their name out of a room's line only with delete all.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { deleteAll, groupOf, leave, memberIdOf, timeline } from './support/actions.js';
import { harness, type Harness } from './support/harness.js';
import type { Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { joinsNow, seasonGroup, setClock } from './support/season.js';
import { dinnersWritten, roomLineWritten, roomWritten, thingsOn } from './support/shared.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());
beforeEach(() => db.reset());

type World = Readonly<{ h: Harness; sam: Someone; bob: Someone; samId: string; bobId: string; annId: string; groupId: string }>;

/** Sam and Bob each shared a week; Bob added a thing to Sam's, and ticked one. All three were in Bob's room. */
async function world(): Promise<World> {
  const h = await harness(db, { tuning: { personBurst: 100 } });
  setClock(h, '2027-01-11T10:00:00Z');
  const { sam } = await seasonGroup(h);
  const bob = await joinsNow(h, sam, 'Bob');
  const ann = await joinsNow(h, sam, 'Ann');
  const [samId, bobId, annId] = [await memberIdOf(h, sam), await memberIdOf(h, bob), await memberIdOf(h, ann)];
  const groupId = (await groupOf(h, sam)).id;
  await roomWritten(db, groupId, bobId, [bobId, samId]);
  await roomLineWritten(db, groupId, [bobId, samId, annId]);
  await dinnersWritten(db, groupId, samId, '2027-01-11', [{ item: 'eggs', tickedBy: bobId }, { item: 'Milk', addedBy: bobId }, { item: 'Tea', addedBy: samId }]);
  await dinnersWritten(db, groupId, bobId, '2027-01-18', [{ item: 'rice' }, { item: 'Soap', addedBy: samId }]);
  return { h, sam, bob, samId, bobId, annId, groupId };
}

const inRooms = async (): Promise<readonly unknown[]> => (await db.query('SELECT member_id FROM together_people')).rows;
const linesOf = async (w: World, type: string) => (await timeline(w.h, w.sam)).items.filter((item) => item.type === type).map((item) => item.data);

describe('leaving', () => {
  it('takes the person out of the room, and their dinners and what they added with them', async () => {
    const w = await world();
    expect(await linesOf(w, 'dinners_shared')).toHaveLength(2);
    expect((await leave(w.h, w.bob)).statusCode).toBe(204);
    expect(await inRooms()).toEqual([{ member_id: w.samId }]);
    expect((await db.query('SELECT count(*)::int AS rooms FROM together_rooms')).rows).toEqual([{ rooms: 1 }]);
    expect(await thingsOn(db)).toEqual([
      { item: 'eggs', ticked: true, ticked_by: null },
      { item: 'Tea', ticked: false, ticked_by: null },
    ]);
    expect(await linesOf(w, 'dinners_shared')).toEqual([{ member: { memberId: w.samId, displayName: 'Sam', you: true }, week: '2027-01-11' }]);
    expect((await linesOf(w, 'together'))[0]).toMatchObject({ people: [{ displayName: 'Bob' }, { displayName: 'Sam' }, { displayName: 'Ann' }] });
  });
});

describe('delete all', () => {
  it('does the same, takes them out of a room’s line, and leaves the room they opened to the rest', async () => {
    const w = await world();
    expect((await deleteAll(w.h, w.bob)).statusCode).toBe(204);
    await w.h.idle();
    expect((await db.query('SELECT opened_by FROM together_rooms')).rows).toEqual([{ opened_by: null }]);
    expect(await inRooms()).toEqual([{ member_id: w.samId }]);
    expect(await thingsOn(db)).toHaveLength(2);
    expect((await linesOf(w, 'together'))[0]).toMatchObject({ people: [{ displayName: 'Sam' }, { displayName: 'Ann' }] });
  });

  it('takes a room’s line back when it would name one person', async () => {
    const w = await world();
    await db.query(`UPDATE chat_events SET data = $1 WHERE type = 'together'`, [JSON.stringify({ title: 'Legs', people: [w.bobId, w.samId] })]);
    expect((await deleteAll(w.h, w.bob)).statusCode).toBe(204);
    await w.h.idle();
    expect(await linesOf(w, 'together')).toEqual([]);
    expect((await db.query(`SELECT data -> 'people' AS people, removed_at IS NULL AS shown FROM chat_events WHERE type = 'together'`)).rows).toEqual([
      { people: [], shown: false },
    ]);
  });
});
