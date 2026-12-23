// The rooms as the database holds them (migrations/1798156800000_fourteen-together.sql), read into
// room.ts's shapes. Every row is checked with zod; every statement is parameterised.
//
// Who is in a room is read here and nowhere else (`PEOPLE`): current members whose delete all has not
// begun. A membership that has ended, or a person deleting everything, is out of it from then on.

import { z } from 'zod';

import { workoutIn, type Workout } from '../book/content.js';
import { WRITERS } from '../book/store.js';
import type { Queryable } from '../people/db.js';
import { CHECK_IN_TYPES } from '../scoring/person.js';
import type { Room, RoomPerson } from './room.js';
import { PERSON_STATES } from './schemas.js';

const RoomRow = z.object({
  id: z.string(),
  group_id: z.string(),
  opened_by: z.string().nullable(),
  library: z.boolean(),
  words_by: z.string().nullable(),
  title: z.string(),
  steps: z.number().int(),
  written_by: z.enum(WRITERS).nullable(),
  check_in: z.enum(CHECK_IN_TYPES).nullable(),
  opened_at: z.date(),
  starts_at: z.date().nullable(),
  ended_at: z.date().nullable(),
});
const PersonRow = z.object({
  room_id: z.string(),
  member_id: z.string(),
  display_name: z.string(),
  shares: z.boolean(),
  state: z.enum(PERSON_STATES),
  step: z.number().int(),
  joined_at: z.date(),
  began_at: z.date().nullable(),
  paused_at: z.date().nullable(),
  paused_ms: z.string().transform(Number),
  finished_at: z.date().nullable(),
});
const ContentRow = z.object({ content: z.unknown() });

/** A room without its workout, which can be 16 KB: its title, and its moves with rounds counted (schemas.ts stepsOf). */
const ROOM = `SELECT r.id, r.group_id, r.opened_by, r.library, r.words_by, r.content ->> 'title' AS title,
       (SELECT coalesce(sum((part ->> 'rounds')::int * jsonb_array_length(part -> 'moves')), 0)
          FROM jsonb_array_elements(r.content -> 'parts') AS part)::int AS steps,
       r.written_by, r.check_in, r.opened_at, r.starts_at, r.ended_at
  FROM together_rooms r`;

const PEOPLE = `SELECT t.room_id, t.member_id, p.display_name, (m.shares_check_ins AND m.stepped_back_at IS NULL) AS shares,
       t.state, t.step, t.joined_at, t.began_at, t.paused_at, t.paused_ms::text AS paused_ms, t.finished_at
  FROM together_people t JOIN members m ON m.id = t.member_id JOIN people p ON p.id = m.person_id
 WHERE t.room_id = ANY($1::uuid[]) AND m.left_at IS NULL AND p.erasing_at IS NULL
 ORDER BY t.joined_at, t.member_id`;

function personOfRow(row: z.output<typeof PersonRow>): RoomPerson {
  return {
    memberId: row.member_id,
    displayName: row.display_name,
    sharesCheckIns: row.shares,
    state: row.state,
    step: row.step,
    joinedAt: row.joined_at,
    beganAt: row.began_at,
    pausedAt: row.paused_at,
    pausedMs: row.paused_ms,
    finishedAt: row.finished_at,
  };
}

/** The rooms `where` picks, each with who is in it. */
export async function roomsWhere(q: Queryable, where: string, params: readonly unknown[]): Promise<Room[]> {
  const rooms = (await q.query(`${ROOM} WHERE ${where}`, params)).rows.map((row) => RoomRow.parse(row));
  if (rooms.length === 0) return [];
  const people = (await q.query(PEOPLE, [rooms.map((room) => room.id)])).rows.map((row) => PersonRow.parse(row));
  return rooms.map((room) => ({
    id: room.id,
    groupId: room.group_id,
    openedBy: room.opened_by,
    fromLibrary: room.library,
    wordsBy: room.words_by,
    title: room.title,
    steps: room.steps,
    writer: room.written_by,
    checkIn: room.check_in,
    openedAt: room.opened_at,
    startsAt: room.starts_at,
    endedAt: room.ended_at,
    people: people.filter((person) => person.room_id === room.id).map(personOfRow),
  }));
}

/** In a transaction: the room with its row locked to the end of it, or null when there is none. */
export async function lockedRoom(tx: Queryable, id: string): Promise<Room | null> {
  const [room] = await roomsWhere(tx, 'r.id = $1 FOR UPDATE OF r', [id]);
  return room ?? null;
}

/** The room's workout; null when the room has gone, or holds one this server cannot read. */
export async function workoutOfRoom(q: Queryable, id: string): Promise<Workout | null> {
  const [row] = (await q.query('SELECT content FROM together_rooms WHERE id = $1', [id])).rows;
  if (row === undefined) return null;
  const content = workoutIn(false).safeParse(ContentRow.parse(row).content);
  return content.success ? content.data : null;
}
