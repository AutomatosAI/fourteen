// A group's room in Automatos, as the server keeps it (group_rooms), and the group's roster: every
// membership the group ever had, for naming the authors of messages and the members of lines.
//
// A room is made the first time the group needs it. Two requests must not make two rooms: the first
// to claim the row makes it; a claim older than CLAIM_STALE_MS (a request that died) can be taken
// over. `synced` is what the server last put in the room: each member's name as sent, by person id,
// and the agents. `changed_seq` moves on every write the server makes into the room, so a poll knows
// when to read Automatos again; `watch_until` makes polls read it anyway for a while (a coach still
// answering after the server stopped waiting).

import { z } from 'zod';

import type { Db } from '../people/db.js';
import { isPersonId, type PersonId } from '../people/ids.js';

export type Synced = Readonly<{ members: Readonly<Record<string, string>>; agents: readonly string[] }>;

export const EMPTY_SYNCED: Synced = Object.freeze({ members: {}, agents: [] });

export type RoomRow = Readonly<{ roomId: string | null; synced: Synced; changedSeq: number; watchUntil: Date | null }>;

export type Claim =
  | Readonly<{ kind: 'ready'; roomId: string; synced: Synced }>
  | Readonly<{ kind: 'make' }>
  | Readonly<{ kind: 'busy' }>;

export type RosterEntry = Readonly<{ memberId: string; personId: PersonId; displayName: string; current: boolean }>;

/** A claim to make a room is given up as dead after this long. */
export const CLAIM_STALE_MS = 30_000;

export interface RoomStore {
  roomOf(groupId: string): Promise<RoomRow | null>;
  /** The room when there is one; else whether this call may make it. */
  claim(groupId: string, at: Date): Promise<Claim>;
  /** The room this call made, with what was put in it. */
  made(groupId: string, roomId: string, synced: Synced): Promise<void>;
  /** Gives a claim up (making the room failed). */
  unclaim(groupId: string): Promise<void>;
  setSynced(groupId: string, roomId: string, synced: Synced): Promise<void>;
  /** The room is gone in Automatos: the next call makes a new one. */
  forget(groupId: string, roomId: string): Promise<void>;
  /** The server wrote into the room. */
  changed(groupId: string): Promise<void>;
  /** Polls read Automatos until `until`. */
  watch(groupId: string, until: Date): Promise<void>;
  /** Every membership the group ever had, the current ones marked. */
  rosterOf(groupId: string): Promise<RosterEntry[]>;
}

export const SyncedShape = z.object({
  members: z.record(z.string(), z.string()),
  agents: z.array(z.string()),
});

const RoomRowShape = z.object({
  room_id: z.string().nullable(),
  synced: SyncedShape,
  changed_seq: z
    .string()
    .regex(/^\d{1,15}$/)
    .transform(Number),
  watch_until: z.date().nullable(),
});

const RosterRow = z.object({
  id: z.string(),
  person_id: z.string().refine(isPersonId),
  display_name: z.string().nullable(),
  current: z.boolean(),
});

async function roomOf(db: Db, groupId: string): Promise<RoomRow | null> {
  const result = await db.query(
    'SELECT room_id, synced, changed_seq::text AS changed_seq, watch_until FROM group_rooms WHERE group_id = $1',
    [groupId],
  );
  const [row] = result.rows;
  if (row === undefined) return null;
  const parsed = RoomRowShape.parse(row);
  return { roomId: parsed.room_id, synced: parsed.synced, changedSeq: parsed.changed_seq, watchUntil: parsed.watch_until };
}

async function claim(db: Db, groupId: string, at: Date): Promise<Claim> {
  const taken = await db.query(
    `INSERT INTO group_rooms (group_id, claimed_at) VALUES ($1, $2)
     ON CONFLICT (group_id) DO UPDATE SET claimed_at = EXCLUDED.claimed_at
      WHERE group_rooms.room_id IS NULL AND group_rooms.claimed_at < $3
     RETURNING group_id`,
    [groupId, at, new Date(at.getTime() - CLAIM_STALE_MS)],
  );
  if (taken.rows.length > 0) return { kind: 'make' };
  const row = await roomOf(db, groupId);
  return row === null || row.roomId === null ? { kind: 'busy' } : { kind: 'ready', roomId: row.roomId, synced: row.synced };
}

async function rosterOf(db: Db, groupId: string): Promise<RosterEntry[]> {
  const result = await db.query(
    `SELECT m.id, m.person_id, p.display_name, (m.left_at IS NULL) AS current
       FROM members m JOIN people p ON p.id = m.person_id
      WHERE m.group_id = $1
      ORDER BY m.joined_at, m.id`,
    [groupId],
  );
  return result.rows.map((row) => {
    const parsed = RosterRow.parse(row);
    return { memberId: parsed.id, personId: parsed.person_id, displayName: parsed.display_name ?? '', current: parsed.current };
  });
}

const BUMP = 'changed_seq = changed_seq + 1';

export function createRoomStore(db: Db): RoomStore {
  const run = async (text: string, params: readonly unknown[]): Promise<void> => {
    await db.query(text, params);
  };
  return Object.freeze({
    roomOf: (groupId: string) => roomOf(db, groupId),
    claim: (groupId: string, at: Date) => claim(db, groupId, at),
    made: (groupId: string, roomId: string, synced: Synced) =>
      run(`UPDATE group_rooms SET room_id = $2, synced = $3, ${BUMP} WHERE group_id = $1`, [groupId, roomId, JSON.stringify(synced)]),
    unclaim: (groupId: string) =>
      run(`UPDATE group_rooms SET claimed_at = 'epoch' WHERE group_id = $1 AND room_id IS NULL`, [groupId]),
    setSynced: (groupId: string, roomId: string, synced: Synced) =>
      run('UPDATE group_rooms SET synced = $3 WHERE group_id = $1 AND room_id = $2', [groupId, roomId, JSON.stringify(synced)]),
    forget: (groupId: string, roomId: string) =>
      run(
        `UPDATE group_rooms SET room_id = NULL, synced = $3, claimed_at = 'epoch', ${BUMP} WHERE group_id = $1 AND room_id = $2`,
        [groupId, roomId, JSON.stringify(EMPTY_SYNCED)],
      ),
    changed: (groupId: string) => run(`UPDATE group_rooms SET ${BUMP} WHERE group_id = $1`, [groupId]),
    watch: (groupId: string, until: Date) =>
      run(
        `UPDATE group_rooms SET watch_until = GREATEST(coalesce(watch_until, $2), $2), ${BUMP} WHERE group_id = $1`,
        [groupId, until],
      ),
    rosterOf: (groupId: string) => rosterOf(db, groupId),
  });
}
