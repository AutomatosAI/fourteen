// Plans: who is in for a session on a day (PRD-002 US-207). A plan is its `plan` line in chat_events,
// one a member a day (the day it is for): written in place when the person changes their mind (a new
// seq, so a poll sees it again), taken back with it (removed, its cheers with it). Every row read is
// checked with zod; every statement is parameterised.
//
// A write takes the group's lines, then the member's row (the order leaving takes them), and writes
// only while the membership has not ended. One plan goes to each of a person's groups that takes it
// (docs/api.md, "More than one group"), in one transaction, the groups in id order (inEveryGroup). A
// plan written or taken back for a day takes the place of that day's row in the week plan
// (plans/week-store.ts), so a day taken back never comes back at noon; the week's last day taken back
// takes its `week_planned` line too. Plans older than PLANS_KEPT_DAYS are deleted by the jobs:
// each becomes a tombstone (a removed line with no member, day or data, as delete all leaves), so a
// poll can still say it went, and its cheers go.

import { randomUUID } from 'node:crypto';

import { z } from 'zod';

import { COLUMNS, lineOf, lockLines, NEXT_SEQ, type EventLine } from '../chat/events-store.js';
import type { PlanData } from '../chat/event-data.js';
import { inEveryGroup, lockCurrent, type GroupTarget } from '../groups/current-member.js';
import type { Db, Queryable } from '../people/db.js';
import { weekLineBackIn } from './week-line.js';

export const PLANS_KEPT_DAYS = 7;

export type PlanWritten = Readonly<{ lineId: string; created: boolean }>;

/** A group a plan goes to, and the plan on that group's own day. */
export type PlanTarget = GroupTarget & Readonly<{ data: PlanData }>;

export interface PlanStore {
  /** Writes the member's plan for a day: the line's id, and whether the day had none showing before.
   * Throws MembershipEnded when the member has left. */
  put(groupId: string, memberId: string, data: PlanData, at: Date): Promise<PlanWritten>;
  /** Takes the member's plan for a day back. */
  remove(groupId: string, memberId: string, day: string, at: Date): Promise<void>;
  /** One plan kept in each of a person's groups that takes it, in one transaction (inEveryGroup): null
   * for a group passed over. Throws MembershipEnded when every membership has ended. */
  putEvery(targets: readonly PlanTarget[], at: Date): Promise<(PlanWritten | null)[]>;
  /** The day's plan taken back in each of a person's groups given, in one transaction. */
  removeEvery(targets: readonly GroupTarget[], day: string, at: Date): Promise<void>;
  /** The group's plans for these days that stand, as lines. */
  plansOn(groupId: string, days: readonly string[]): Promise<EventLine[]>;
  /** Deletes the plans for days before `day`: how many. */
  deleteBefore(day: string, at: Date): Promise<number>;
}

const HeldRow = z.object({ id: z.string(), removed: z.boolean() });
const IdRow = z.object({ id: z.string() });
const GroupRow = z.object({ group_id: z.string() });

const WAITING_GONE = 'DELETE FROM week_plans WHERE member_id = $1 AND day = $2';

/** Inside a transaction holding the group's lines and the member's row: the plan written. */
export async function putIn(tx: Queryable, groupId: string, memberId: string, data: PlanData, at: Date): Promise<PlanWritten> {
  await tx.query(WAITING_GONE, [memberId, data.date]);
  const found = await tx.query(
    `SELECT id, (removed_at IS NOT NULL) AS removed FROM chat_events WHERE member_id = $1 AND day = $2 AND type = 'plan'`,
    [memberId, data.date],
  );
  const held = found.rows[0] === undefined ? null : HeldRow.parse(found.rows[0]);
  if (held === null) {
    const lineId = randomUUID();
    await tx.query(
      `INSERT INTO chat_events (id, group_id, member_id, type, day, data, created_at) VALUES ($1, $2, $3, 'plan', $4, $5, $6)`,
      [lineId, groupId, memberId, data.date, JSON.stringify(data), at],
    );
    return { lineId, created: true };
  }
  await tx.query(
    `UPDATE chat_events SET data = $2, removed_at = NULL, seq = ${NEXT_SEQ},
            created_at = CASE WHEN removed_at IS NULL THEN created_at ELSE $3 END
      WHERE id = $1`,
    [held.id, JSON.stringify(data), at],
  );
  return { lineId: held.id, created: held.removed };
}

async function put(db: Db, groupId: string, memberId: string, data: PlanData, at: Date): Promise<PlanWritten> {
  return db.transaction(async (tx) => {
    await lockLines(tx, groupId);
    await lockCurrent(tx, memberId);
    return putIn(tx, groupId, memberId, data, at);
  });
}

/** Inside a transaction holding the group's lines: the day's plan, or its row in the week plan, taken
 * back, its cheers with it, and the week's line when it was the week's last day. */
export async function removeIn(tx: Queryable, memberId: string, day: string, at: Date): Promise<void> {
  const taken = await tx.query(
    `UPDATE chat_events SET removed_at = $3, seq = ${NEXT_SEQ}
      WHERE member_id = $1 AND day = $2 AND type = 'plan' AND removed_at IS NULL RETURNING id`,
    [memberId, day, at],
  );
  const ids = taken.rows.map((row) => IdRow.parse(row).id);
  if (ids.length > 0) await tx.query('DELETE FROM cheers WHERE event_id = ANY($1::uuid[])', [ids]);
  await tx.query(WAITING_GONE, [memberId, day]);
  await weekLineBackIn(tx, memberId, day, at);
}

async function remove(db: Db, groupId: string, memberId: string, day: string, at: Date): Promise<void> {
  await db.transaction(async (tx) => {
    await lockLines(tx, groupId);
    await removeIn(tx, memberId, day, at);
  });
}

async function plansOn(db: Db, groupId: string, days: readonly string[]): Promise<EventLine[]> {
  const result = await db.query(
    `SELECT ${COLUMNS} FROM chat_events
      WHERE group_id = $1 AND type = 'plan' AND removed_at IS NULL AND day = ANY($2::date[])
      ORDER BY created_at, id`,
    [groupId, [...days]],
  );
  return result.rows.flatMap((row) => {
    const line = lineOf(row);
    return line === null ? [] : [line];
  });
}

/** One group's old plans as tombstones, under its lines lock. */
async function deleteInGroup(db: Db, groupId: string, day: string, at: Date): Promise<number> {
  return db.transaction(async (tx) => {
    await lockLines(tx, groupId);
    const gone = await tx.query(
      `UPDATE chat_events SET type = 'left', member_id = NULL, day = NULL, data = '{}',
              removed_at = coalesce(removed_at, $3), seq = ${NEXT_SEQ}
        WHERE group_id = $1 AND type = 'plan' AND day < $2 RETURNING id`,
      [groupId, day, at],
    );
    const ids = gone.rows.map((row) => IdRow.parse(row).id);
    if (ids.length > 0) await tx.query('DELETE FROM cheers WHERE event_id = ANY($1::uuid[])', [ids]);
    return ids.length;
  });
}

async function deleteBefore(db: Db, day: string, at: Date): Promise<number> {
  const groups = await db.query(`SELECT DISTINCT group_id::text AS group_id FROM chat_events WHERE type = 'plan' AND day < $1`, [day]);
  let count = 0;
  for (const row of groups.rows) count += await deleteInGroup(db, GroupRow.parse(row).group_id, day, at);
  return count;
}

export function createPlanStore(db: Db): PlanStore {
  return Object.freeze({
    put: (groupId: string, memberId: string, data: PlanData, at: Date) => put(db, groupId, memberId, data, at),
    remove: (groupId: string, memberId: string, day: string, at: Date) => remove(db, groupId, memberId, day, at),
    putEvery: (targets: readonly PlanTarget[], at: Date) =>
      inEveryGroup(db, targets, (tx, target) => putIn(tx, target.groupId, target.memberId, target.data, at)),
    removeEvery: async (targets: readonly GroupTarget[], day: string, at: Date): Promise<void> => {
      await inEveryGroup(db, targets, (tx, target) => removeIn(tx, target.memberId, day, at));
    },
    plansOn: (groupId: string, days: readonly string[]) => plansOn(db, groupId, days),
    deleteBefore: (day: string, at: Date) => deleteBefore(db, day, at),
  });
}
