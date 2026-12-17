// The `week_planned` line of a member's week plan (docs/api.md, "The week plan"): "Sam has planned
// their week". One a member a week, keyed by the week's Monday in chat_events.week_monday: written
// when a week is first kept with a day in it, left as it is by every later change (which says nothing
// to anyone), and taken back, its cheers with it, once no day of that week is left: no row in
// week_plans and no plan standing, days gone by included. Kept again later, the same line comes back.
//
// Every function here runs inside a transaction holding the group's lines and the member's row
// (groups/current-member.ts).

import { randomUUID } from 'node:crypto';

import { z } from 'zod';

import { NEXT_SEQ } from '../chat/events-store.js';
import type { Queryable } from '../people/db.js';
import { addDays, mondayOf } from '../scoring/calendar.js';

/** A week's last day is this many after its Monday. */
export const LAST_OF_WEEK = 6;

const LineRow = z.object({ id: z.string(), removed: z.boolean() });
const IdRow = z.object({ id: z.string() });
const AnyRow = z.object({ any: z.boolean() });

/** The week has a day in it: its line written, or put back when it had been taken back. */
export async function weekLineIn(tx: Queryable, groupId: string, memberId: string, week: string, at: Date): Promise<void> {
  const found = await tx.query(
    `SELECT id, (removed_at IS NOT NULL) AS removed FROM chat_events
      WHERE member_id = $1 AND type = 'week_planned' AND week_monday = $2 ORDER BY removed_at NULLS FIRST LIMIT 1`,
    [memberId, week],
  );
  const held = found.rows[0] === undefined ? null : LineRow.parse(found.rows[0]);
  if (held === null) {
    await tx.query(
      `INSERT INTO chat_events (id, group_id, member_id, type, week_monday, data, created_at) VALUES ($1, $2, $3, 'week_planned', $4, $5, $6)`,
      [randomUUID(), groupId, memberId, week, JSON.stringify({ week }), at],
    );
  } else if (held.removed) {
    await tx.query(`UPDATE chat_events SET removed_at = NULL, created_at = $2, seq = ${NEXT_SEQ} WHERE id = $1`, [held.id, at]);
  }
}

async function hasDayIn(tx: Queryable, memberId: string, week: string): Promise<boolean> {
  const found = await tx.query(
    `SELECT (EXISTS (SELECT 1 FROM week_plans WHERE member_id = $1 AND day BETWEEN $2 AND $3)
          OR EXISTS (SELECT 1 FROM chat_events WHERE member_id = $1 AND type = 'plan' AND removed_at IS NULL AND day BETWEEN $2 AND $3)) AS any`,
    [memberId, week, addDays(week, LAST_OF_WEEK)],
  );
  return AnyRow.parse(found.rows[0]).any;
}

/** After a day has gone from the week `day` is in: the week's line taken back when none is left. */
export async function weekLineBackIn(tx: Queryable, memberId: string, day: string, at: Date): Promise<void> {
  const week = mondayOf(day);
  if (await hasDayIn(tx, memberId, week)) return;
  const taken = await tx.query(
    `UPDATE chat_events SET removed_at = $3, seq = ${NEXT_SEQ}
      WHERE member_id = $1 AND type = 'week_planned' AND week_monday = $2 AND removed_at IS NULL RETURNING id`,
    [memberId, week, at],
  );
  const ids = taken.rows.map((row) => IdRow.parse(row).id);
  if (ids.length > 0) await tx.query('DELETE FROM cheers WHERE event_id = ANY($1::uuid[])', [ids]);
}
