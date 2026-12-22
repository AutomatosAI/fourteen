// Leaving a group, and the owner removing a member (docs/api.md, "Leaving a group"): one
// transaction, with the group's row locked as a join locks it, so a join and a leave never cross.
//
// The membership is marked left. Its photos (and their pictures; the person's photos sent to Chef
// too, when this was their last group), targets, dry answers, check-ins, pint presses, shared percent, shared steps and distance, "training now", weekly
// marks (usage/), week plan and big nights are deleted; its check-in, pint, joined and
// photo lines are taken back (a new seq, so a poll lists them in `gone`), with its plan, book,
// challenge-done, week-planned, big-night and dinners-shared lines; it is out of the room it trained in, the
// week's dinners it shared go, their list with them, and so do the things it added to another's list; its items leave the group's book and its cheers go
// (groups/leaving-every-day.ts).
// When the owner leaves, the current member who joined first becomes the owner (a tie by memberId).
// One `left` line is written. A member the owner removed is kept in group_bans, so no code of that
// group lets them back in. When the last member leaves, the group's rows go.
//
// What Automatos is owed is written in the same transaction (chat/rooms-owed-store.ts), so it is
// never forgotten: a room's delete when the group goes, or its sync (the member taken out) when a
// member leaves a group whose room exists. The room's id is handed back so the caller can try at
// once; the jobs try again until Automatos takes it (groups/room-work.ts).
//
// A removal names the owner removing (`by`): their role is read here, under the group's lock that
// the removal and every leave take, so one who has just left (and so stopped being the owner) can
// no longer remove anyone: `remover_gone`, or `not_owner` should they hold no owner's place.
//
// The messages the member wrote stay in the room: Automatos holds them, and delete all erases them.

import { randomUUID } from 'node:crypto';

import { z } from 'zod';

import { lockLines, NEXT_SEQ } from '../chat/events-store.js';
import { oweIn } from '../chat/rooms-owed-store.js';
import { takeBackLinesOfDinners } from '../dinners/group-leaving.js';
import type { Db, Queryable } from '../people/db.js';
import { endEveryDayIn } from './leaving-every-day.js';

/** `by`: the memberId of the owner removing the member, for a removal. */
export type Leaving = Readonly<{ memberId: string; at: Date; banned: boolean; by?: string }>;

export type Left =
  | Readonly<{ kind: 'left'; groupId: string; roomId: string | null }>
  | Readonly<{ kind: 'group_gone'; groupId: string; roomId: string | null }>
  | Readonly<{ kind: 'not_a_member' }>
  | Readonly<{ kind: 'remover_gone' | 'not_owner' }>;

const MemberRow = z.object({ group_id: z.string(), person_id: z.string(), role: z.string(), left_at: z.date().nullable() });
const RoomRow = z.object({ room_id: z.string().nullable() });
const CountRow = z.object({ people: z.number().int() });
const RemoverRow = z.object({ group_id: z.string(), role: z.string(), left_at: z.date().nullable() });

/** Every table that hangs off a membership and goes when it ends. */
const MEMBER_ROWS = [
  'photos',
  'member_targets',
  'dry_days',
  'check_ins',
  'pint_presses',
  'weight_shares',
  'activity_weeks',
  'activity_shares',
  'training_now',
  'usage_marks',
  'week_plans',
  'big_nights',
  'league_counts',
  'goal_shares',
  'together_people',
  'group_dinners',
  'group_dinner_items',
] as const;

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
  await takeBackLinesOfDinners(tx, memberId, groupId, at);
  for (const table of MEMBER_ROWS) await tx.query(`DELETE FROM ${table} WHERE member_id = $1`, [memberId]);
  // What they ticked on a group's list stays ticked, with nobody's name on it (docs/api.md, "A group's dinners").
  await tx.query('UPDATE group_dinner_items SET ticked_by = NULL WHERE ticked_by = $1', [memberId]);
  // Chef's photos hang off the person, not the membership: they go when the person leaves their last
  // group, and leaving one of several touches nothing outside that group.
  await tx.query(
    `DELETE FROM photos p WHERE p.use = 'coach' AND p.person_id = (SELECT person_id FROM members WHERE id = $1)
        AND NOT EXISTS (SELECT 1 FROM members o
                         WHERE o.person_id = p.person_id AND o.left_at IS NULL AND o.id <> $1)`,
    [memberId],
  );
  await endEveryDayIn(tx, memberId, at);
  await tx.query(
    `UPDATE chat_events SET removed_at = $2, seq = ${NEXT_SEQ}
      WHERE member_id = $1 AND removed_at IS NULL
        AND type IN ('check_in', 'pint', 'joined', 'book', 'plan', 'challenge_done', 'photo', 'week_planned', 'big_night', 'dinners_shared')`,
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

async function roomOf(tx: Queryable, groupId: string): Promise<string | null> {
  const room = await tx.query('SELECT room_id FROM group_rooms WHERE group_id = $1', [groupId]);
  return room.rows[0] === undefined ? null : RoomRow.parse(room.rows[0]).room_id;
}

async function groupGone(tx: Queryable, groupId: string, at: Date): Promise<Left> {
  const roomId = await roomOf(tx, groupId);
  if (roomId !== null) await oweIn(tx, { roomId, kind: 'delete', groupId: null, at });
  await tx.query('DELETE FROM groups WHERE id = $1', [groupId]);
  return { kind: 'group_gone', groupId, roomId };
}

/** Under the group's lock: why the owner `by` may not remove this member of `groupId`, or null. */
async function removerRefusal(tx: Queryable, by: string, groupId: string): Promise<Left | null> {
  const found = await tx.query('SELECT group_id, role, left_at FROM members WHERE id = $1', [by]);
  const remover = RemoverRow.safeParse(found.rows[0]);
  if (!remover.success || remover.data.left_at !== null) return { kind: 'remover_gone' };
  if (remover.data.group_id !== groupId) return { kind: 'not_a_member' };
  return remover.data.role === 'owner' ? null : { kind: 'not_owner' };
}

async function writeLeft(tx: Queryable, leaving: Leaving, groupId: string): Promise<Left> {
  await tx.query(`INSERT INTO chat_events (id, group_id, member_id, type, data, created_at) VALUES ($1, $2, $3, 'left', '{}', $4)`, [
    randomUUID(),
    groupId,
    leaving.memberId,
    leaving.at,
  ]);
  const roomId = await roomOf(tx, groupId);
  if (roomId !== null) await oweIn(tx, { roomId, kind: 'sync', groupId, at: leaving.at });
  return { kind: 'left', groupId, roomId };
}

/** In a transaction: the membership ends as docs/api.md says. */
export async function leaveIn(tx: Queryable, leaving: Leaving): Promise<Left> {
  const member = await lockedMember(tx, leaving.memberId);
  if (member === null) return { kind: 'not_a_member' };
  const groupId = member.group_id;
  const refusal = leaving.by === undefined ? null : await removerRefusal(tx, leaving.by, groupId);
  if (refusal !== null) return refusal;
  await endMembership(tx, leaving.memberId, groupId, leaving.at);
  if (leaving.banned) {
    await tx.query('INSERT INTO group_bans (group_id, person_id, banned_at) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [
      groupId,
      member.person_id,
      leaving.at,
    ]);
  }
  const counted = await tx.query('SELECT count(*)::int AS people FROM members WHERE group_id = $1 AND left_at IS NULL', [groupId]);
  if (CountRow.parse(counted.rows[0]).people === 0) return groupGone(tx, groupId, leaving.at);
  if (member.role === 'owner') await passOwnership(tx, groupId);
  return writeLeft(tx, leaving, groupId);
}

export function leave(db: Db, leaving: Leaving): Promise<Left> {
  return db.transaction((tx) => leaveIn(tx, leaving));
}
