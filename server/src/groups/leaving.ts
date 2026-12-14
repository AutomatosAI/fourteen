// Leaving a group, and the owner removing a member (docs/api.md, "Leaving a group"): one
// transaction, with the group's row locked as a join locks it, so a join and a leave never cross.
//
// The membership is marked left. Its targets, dry answers, check-ins and pint presses are deleted;
// its check-in, pint and joined lines are taken back (a new seq, so a poll lists them in `gone`).
// When the owner leaves, the current member who joined first becomes the owner (a tie by memberId).
// One `left` line is written. A member the owner removed is kept in group_bans, so no code of that
// group lets them back in. When the last member leaves, the group's rows go, with its room's id
// handed back so the caller can delete the room in Automatos.
//
// The messages the member wrote stay in the room: Automatos holds them, and delete all erases them.

import { randomUUID } from 'node:crypto';

import { z } from 'zod';

import { lockLines, NEXT_SEQ } from '../chat/events-store.js';
import type { Db, Queryable } from '../people/db.js';

export type Leaving = Readonly<{ memberId: string; at: Date; banned: boolean }>;

export type Left =
  | Readonly<{ kind: 'left'; groupId: string }>
  | Readonly<{ kind: 'group_gone'; groupId: string; roomId: string | null }>
  | Readonly<{ kind: 'not_a_member' }>;

const MemberRow = z.object({ group_id: z.string(), person_id: z.string(), role: z.string(), left_at: z.date().nullable() });
const RoomRow = z.object({ room_id: z.string().nullable() });
const CountRow = z.object({ people: z.number().int() });

/** Every table that hangs off a membership and goes when it ends. */
const MEMBER_ROWS = ['member_targets', 'dry_days', 'check_ins', 'pint_presses'] as const;

async function lockedMember(tx: Queryable, memberId: string): Promise<z.infer<typeof MemberRow> | null> {
  const first = await tx.query('SELECT group_id FROM members WHERE id = $1', [memberId]);
  const group = z.object({ group_id: z.string() }).safeParse(first.rows[0]);
  if (!group.success) return null;
  await tx.query('SELECT 1 FROM groups WHERE id = $1 FOR UPDATE', [group.data.group_id]);
  const found = await tx.query('SELECT group_id, person_id, role, left_at FROM members WHERE id = $1', [memberId]);
  const row = MemberRow.parse(found.rows[0]);
  return row.left_at === null ? row : null;
}

async function endMembership(tx: Queryable, memberId: string, groupId: string, at: Date): Promise<void> {
  // The lock order of groups/current-member.ts: the group (lockedMember), its lines, then the
  // member's row, before anything is deleted, so a write in flight lands first or finds it ended.
  await lockLines(tx, groupId);
  await tx.query('SELECT 1 FROM members WHERE id = $1 FOR UPDATE', [memberId]);
  for (const table of MEMBER_ROWS) await tx.query(`DELETE FROM ${table} WHERE member_id = $1`, [memberId]);
  await tx.query(
    `UPDATE chat_events SET removed_at = $2, seq = ${NEXT_SEQ}
      WHERE member_id = $1 AND removed_at IS NULL AND type IN ('check_in', 'pint', 'joined')`,
    [memberId, at],
  );
  await tx.query('UPDATE members SET left_at = $2 WHERE id = $1', [memberId, at]);
}

async function passOwnership(tx: Queryable, groupId: string): Promise<void> {
  await tx.query(
    `UPDATE members SET role = 'owner'
      WHERE id = (SELECT id FROM members WHERE group_id = $1 AND left_at IS NULL ORDER BY joined_at, id LIMIT 1)`,
    [groupId],
  );
}

async function groupGone(tx: Queryable, groupId: string): Promise<Left> {
  const room = await tx.query('SELECT room_id FROM group_rooms WHERE group_id = $1', [groupId]);
  const roomId = room.rows[0] === undefined ? null : RoomRow.parse(room.rows[0]).room_id;
  await tx.query('DELETE FROM groups WHERE id = $1', [groupId]);
  return { kind: 'group_gone', groupId, roomId };
}

/** In a transaction: the membership ends as docs/api.md says. */
export async function leaveIn(tx: Queryable, leaving: Leaving): Promise<Left> {
  const member = await lockedMember(tx, leaving.memberId);
  if (member === null) return { kind: 'not_a_member' };
  const groupId = member.group_id;
  await endMembership(tx, leaving.memberId, groupId, leaving.at);
  if (leaving.banned) {
    await tx.query('INSERT INTO group_bans (group_id, person_id, banned_at) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [
      groupId,
      member.person_id,
      leaving.at,
    ]);
  }
  const counted = await tx.query('SELECT count(*)::int AS people FROM members WHERE group_id = $1 AND left_at IS NULL', [groupId]);
  if (CountRow.parse(counted.rows[0]).people === 0) return groupGone(tx, groupId);
  if (member.role === 'owner') await passOwnership(tx, groupId);
  await tx.query(`INSERT INTO chat_events (id, group_id, member_id, type, data, created_at) VALUES ($1, $2, $3, 'left', '{}', $4)`, [
    randomUUID(),
    groupId,
    leaving.memberId,
    leaving.at,
  ]);
  return { kind: 'left', groupId };
}

export function leave(db: Db, leaving: Leaving): Promise<Left> {
  return db.transaction((tx) => leaveIn(tx, leaving));
}
