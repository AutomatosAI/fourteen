// A room and a group's dinners written straight in SQL, for the tests of what goes when a person
// leaves or deletes everything, before the routes that write them are built (PRD-009).

import { randomUUID } from 'node:crypto';

import { WORKOUT } from '../../book/__tests__/support/fixtures.js';
import { dinnersFor } from '../../drafts/__tests__/support/ahead.js';
import type { TestDb } from './pglite-db.js';

const AT = new Date('2027-01-11T12:00:00.000Z');

/** A room `opener` opened, with everyone in `people` in it. */
export async function roomWritten(db: TestDb, groupId: string, opener: string, people: readonly string[]): Promise<string> {
  const id = randomUUID();
  await db.query(
    `INSERT INTO together_rooms (id, group_id, opened_by, library, words_by, content, state, opened_at, starts_at)
     VALUES ($1, $2, $3, false, $3, $4, 'going', $5, $5)`,
    [id, groupId, opener, JSON.stringify(WORKOUT), AT],
  );
  for (const member of people) {
    await db.query('INSERT INTO together_people (room_id, member_id, joined_at) VALUES ($1, $2, $3)', [id, member, AT]);
  }
  return id;
}

/** A room's line in the chat. */
export async function roomLineWritten(db: TestDb, groupId: string, people: readonly string[]): Promise<string> {
  const id = randomUUID();
  await db.query(`INSERT INTO chat_events (id, group_id, type, data, created_at) VALUES ($1, $2, 'together', $3, $4)`, [
    id, groupId, JSON.stringify({ title: WORKOUT.title, people }), AT,
  ]);
  return id;
}

type Thing = Readonly<{ item: string; addedBy?: string; tickedBy?: string }>;

/** `sharer`'s dinners for a week in the group, their line, and the things on the list. */
export async function dinnersWritten(db: TestDb, groupId: string, sharer: string, week: string, things: readonly Thing[]): Promise<string> {
  const id = randomUUID();
  await db.query('INSERT INTO group_dinners (id, group_id, week_monday, member_id, content, shared_at) VALUES ($1, $2, $3, $4, $5, $6)', [
    id, groupId, week, sharer, JSON.stringify(dinnersFor('mon', 'tue')), AT,
  ]);
  await db.query(
    `INSERT INTO chat_events (id, group_id, member_id, type, week_monday, data, created_at) VALUES ($1, $2, $3, 'dinners_shared', $4, $5, $6)`,
    [randomUUID(), groupId, sharer, week, JSON.stringify({ week }), AT],
  );
  for (const [place, thing] of things.entries()) {
    const ticked = thing.tickedBy !== undefined;
    await db.query(
      `INSERT INTO group_dinner_items (id, dinners_id, place, aisle, item, member_id, ticked, ticked_by, tick_at)
       VALUES ($1, $2, $3, 'other', $4, $5, $6, $7, $8)`,
      [randomUUID(), id, place, thing.item, thing.addedBy ?? null, ticked, thing.tickedBy ?? null, ticked ? AT : null],
    );
  }
  return id;
}

/** What is on the group's lists: each thing, whether it is ticked and by whom. */
export const thingsOn = async (db: TestDb): Promise<readonly unknown[]> =>
  (await db.query('SELECT item, ticked, ticked_by FROM group_dinner_items ORDER BY dinners_id, place')).rows;
