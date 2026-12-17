// Steps and distance shared with a group (activity_shares, activity_weeks; docs/api.md, "Steps and
// distance shared"). A share is a membership's switch for one kind; a week's total hangs off it, so
// turning the switch off deletes every total with it (the foreign key). Every row read is checked
// with zod; every statement is parameterised. No total is ever logged.
//
// A total is written under the member's row lock while the membership is current
// (groups/current-member.ts), so a leave in flight either deletes what it wrote or refuses it (404
// no_group). Only a start (the person's own tap) writes the switch; a total without one is written
// only while the switch is on, in the same statement that reads it, so a total on its way when the
// person turns it off can never bring it back. A stop takes the member's row lock as a write does.
// The rows go with the membership on a leave and on delete all (groups/leaving.ts), and the totals
// of a season the group has moved on from, or that ended 30 days ago, by a job (`expire`).

import { z } from 'zod';

import { lockCurrent } from '../groups/current-member.js';
import type { Db, Queryable } from '../people/db.js';

export const ACTIVITY_KINDS = ['steps', 'distance'] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

/** Totals are kept this many days after their season ends. */
export const KEPT_AFTER_SEASON_DAYS = 30;

/** A week's total, sent by the phone: the share's season and the week's first day in it. */
export type WeekTotal = Readonly<{ seasonId: string; week: string; total: number }>;

/** A total as a board reads it. */
export type SharedTotal = Readonly<{ memberId: string; total: number }>;

export interface ActivityStore {
  /** The kinds the member shares now. */
  kindsOf(memberId: string): Promise<readonly ActivityKind[]>;
  /** Writes the week's total. With `start`, it turns the share on first; without, false when the
   * share is off, and nothing is written. Throws MembershipEnded when the membership has ended. */
  update(memberId: string, kind: ActivityKind, sent: WeekTotal, at: Date, start: boolean): Promise<boolean>;
  /** Turns the share off, under the member's lock: its totals go with it. */
  remove(memberId: string, kind: ActivityKind): Promise<void>;
  /** The current members of the group who share the kind, with their total for the week (0 none sent). */
  sharedIn(groupId: string, kind: ActivityKind, seasonId: string, week: string): Promise<SharedTotal[]>;
  /** Deletes the totals of a season the group has moved on from, or that ended 30 days ago: the count. */
  expire(at: Date): Promise<number>;
}

const KindRow = z.object({ kind: z.enum(ACTIVITY_KINDS) });
const SharedRow = z.object({ member_id: z.string(), total: z.number().int() });

async function writeTotal(tx: Queryable, memberId: string, kind: ActivityKind, sent: WeekTotal, at: Date): Promise<boolean> {
  const written = await tx.query(
    `INSERT INTO activity_weeks (member_id, kind, season_id, week, total, updated_at)
       SELECT member_id, kind, $3, $4, $5, $6 FROM activity_shares WHERE member_id = $1 AND kind = $2
     ON CONFLICT (member_id, kind, season_id, week) DO UPDATE SET total = EXCLUDED.total, updated_at = EXCLUDED.updated_at
     RETURNING member_id`,
    [memberId, kind, sent.seasonId, sent.week, sent.total, at],
  );
  return written.rows.length > 0;
}

async function update(db: Db, memberId: string, kind: ActivityKind, sent: WeekTotal, at: Date, start: boolean): Promise<boolean> {
  return db.transaction(async (tx) => {
    await lockCurrent(tx, memberId);
    if (start) {
      await tx.query(
        'INSERT INTO activity_shares (member_id, kind, started_at) VALUES ($1, $2, $3) ON CONFLICT (member_id, kind) DO NOTHING',
        [memberId, kind, at],
      );
    }
    return writeTotal(tx, memberId, kind, sent, at);
  });
}

async function remove(db: Db, memberId: string, kind: ActivityKind): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.query('SELECT 1 FROM members WHERE id = $1 FOR UPDATE', [memberId]);
    await tx.query('DELETE FROM activity_shares WHERE member_id = $1 AND kind = $2', [memberId, kind]);
  });
}

/** The totals of a season a later season of its group has begun after, or that ended 30 days ago. */
const EXPIRED = `
  DELETE FROM activity_weeks a USING seasons s, groups g
   WHERE s.id = a.season_id AND g.id = s.group_id
     AND (s.ends_on + $2::int < ($1::timestamptz AT TIME ZONE g.time_zone)::date
          OR EXISTS (SELECT 1 FROM seasons later
                      WHERE later.group_id = s.group_id AND later.starts_on > s.ends_on
                        AND later.starts_on <= ($1::timestamptz AT TIME ZONE g.time_zone)::date))
  RETURNING a.member_id`;

const SHARED_IN = `
  SELECT s.member_id, COALESCE(w.total, 0) AS total
    FROM activity_shares s
    JOIN members m ON m.id = s.member_id
    LEFT JOIN activity_weeks w ON w.member_id = s.member_id AND w.kind = s.kind AND w.season_id = $3 AND w.week = $4
   WHERE m.group_id = $1 AND m.left_at IS NULL AND s.kind = $2`;

export function createActivityStore(db: Db): ActivityStore {
  return Object.freeze({
    kindsOf: async (memberId: string): Promise<readonly ActivityKind[]> => {
      const found = await db.query('SELECT kind FROM activity_shares WHERE member_id = $1 ORDER BY kind', [memberId]);
      return found.rows.map((row) => KindRow.parse(row).kind);
    },
    update: (memberId: string, kind: ActivityKind, sent: WeekTotal, at: Date, start: boolean) =>
      update(db, memberId, kind, sent, at, start),
    remove: (memberId: string, kind: ActivityKind): Promise<void> => remove(db, memberId, kind),
    sharedIn: async (groupId: string, kind: ActivityKind, seasonId: string, week: string): Promise<SharedTotal[]> => {
      const result = await db.query(SHARED_IN, [groupId, kind, seasonId, week]);
      return result.rows.map((row) => {
        const parsed = SharedRow.parse(row);
        return { memberId: parsed.member_id, total: parsed.total };
      });
    },
    expire: async (at: Date): Promise<number> => (await db.query(EXPIRED, [at, KEPT_AFTER_SEASON_DAYS])).rows.length,
  });
}
