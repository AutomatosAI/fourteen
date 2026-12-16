// The shared percents (weight_shares; docs/api.md, "Share as percent"): one a membership, keyed by
// the membership and its season, in tenths. Every row read is checked with zod; every statement is
// parameterised. The percent sent is used to work out `counts` (weight/counts.ts) and is never kept,
// logged or answered back to anyone but its sender.
//
// An update locks the member's row while the membership is current (groups/current-member.ts), so a
// leave in flight either deletes the row it wrote or refuses it (404 no_group). Only a start (the
// person's own tap) writes a new row; an update without one is one UPDATE of a row of the season
// that is there, under the lock a stop (`remove`) takes too, so an update on its way when the person
// stops can never bring the row back: it finds none and writes nothing. A row goes when the
// member stops sharing, leaves or deletes everything (groups/leaving.ts deletes it with the
// membership's rows), when the group's next season begins, and 30 days after its season ends
// (`expire`, a job).

import { z } from 'zod';

import { lockCurrent } from '../groups/current-member.js';
import type { Db, Queryable } from '../people/db.js';
import { nextShare, type Sent, type Share } from './counts.js';

/** A share is kept this many days after its season ends. */
export const KEPT_AFTER_SEASON_DAYS = 30;

/** A share as a board reads it: the membership and the figure that counts, in tenths. */
export type Shared = Readonly<{ memberId: string; counts: number }>;

export interface WeightStore {
  /** The member's share in the season, or null. */
  shareOf(memberId: string, seasonId: string): Promise<Share | null>;
  /** Brings the member's share up to date with what they sent: the share after it. With `start`, it
   * turns sharing on when it is off; without, null when no share of the sent season is on, and
   * nothing is written. Throws MembershipEnded when the membership has ended. */
  update(memberId: string, sent: Sent, at: Date, start: boolean): Promise<Share | null>;
  /** Stops the member sharing, under the member's lock: their figures go. */
  remove(memberId: string): Promise<void>;
  /** The current members of the group who share in the season. */
  sharedIn(groupId: string, seasonId: string): Promise<Shared[]>;
  /** Deletes the shares of a season the group has moved on from, or that ended 30 days ago: the count. */
  expire(at: Date): Promise<number>;
}

const ShareRow = z.object({
  season_id: z.string(),
  week: z.string(),
  counts: z.number().int(),
  base: z.number().int(),
});
const SharedRow = z.object({ member_id: z.string(), counts: z.number().int() });

function shareOfRow(row: unknown): Share {
  const parsed = ShareRow.parse(row);
  return { seasonId: parsed.season_id, week: parsed.week, counts: parsed.counts, base: parsed.base };
}

const SHARE_COLUMNS = 'season_id, week::text AS week, counts, base';

/** A start: the share written whether or not one was on (a new season's starts from 0). */
async function started(tx: Queryable, memberId: string, share: Share, at: Date): Promise<Share> {
  await tx.query(
    `INSERT INTO weight_shares (member_id, season_id, week, counts, base, updated_at) VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (member_id) DO UPDATE SET season_id = EXCLUDED.season_id, week = EXCLUDED.week, counts = EXCLUDED.counts,
       base = EXCLUDED.base, updated_at = EXCLUDED.updated_at`,
    [memberId, share.seasonId, share.week, share.counts, share.base, at],
  );
  return share;
}

/** An update: written only over the row of the same season that is there; null when there is none. */
async function updated(tx: Queryable, memberId: string, share: Share, at: Date): Promise<Share | null> {
  const result = await tx.query(
    `UPDATE weight_shares SET week = $3, counts = $4, base = $5, updated_at = $6
      WHERE member_id = $1 AND season_id = $2 RETURNING member_id`,
    [memberId, share.seasonId, share.week, share.counts, share.base, at],
  );
  return result.rows.length === 0 ? null : share;
}

async function update(db: Db, memberId: string, sent: Sent, at: Date, start: boolean): Promise<Share | null> {
  return db.transaction(async (tx) => {
    await lockCurrent(tx, memberId);
    const found = await tx.query(`SELECT ${SHARE_COLUMNS} FROM weight_shares WHERE member_id = $1`, [memberId]);
    const previous = found.rows[0] === undefined ? null : shareOfRow(found.rows[0]);
    if (start) return started(tx, memberId, nextShare(previous, sent), at);
    return previous === null || previous.seasonId !== sent.seasonId ? null : updated(tx, memberId, nextShare(previous, sent), at);
  });
}

/** A stop: the member's row locked (as an update locks it), then the share deleted. */
async function remove(db: Db, memberId: string): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.query('SELECT 1 FROM members WHERE id = $1 FOR UPDATE', [memberId]);
    await tx.query('DELETE FROM weight_shares WHERE member_id = $1', [memberId]);
  });
}

/** A share goes once a later season of its group has begun on the group's clock, or 30 days after
 * its own season's last day. */
const EXPIRED = `
  DELETE FROM weight_shares w USING seasons s, groups g
   WHERE s.id = w.season_id AND g.id = s.group_id
     AND (s.ends_on + $2::int < ($1::timestamptz AT TIME ZONE g.time_zone)::date
          OR EXISTS (SELECT 1 FROM seasons later
                      WHERE later.group_id = s.group_id AND later.starts_on > s.ends_on
                        AND later.starts_on <= ($1::timestamptz AT TIME ZONE g.time_zone)::date))
  RETURNING w.member_id`;

export function createWeightStore(db: Db): WeightStore {
  return Object.freeze({
    shareOf: async (memberId: string, seasonId: string): Promise<Share | null> => {
      const found = await db.query(`SELECT ${SHARE_COLUMNS} FROM weight_shares WHERE member_id = $1 AND season_id = $2`, [
        memberId,
        seasonId,
      ]);
      return found.rows[0] === undefined ? null : shareOfRow(found.rows[0]);
    },
    update: (memberId: string, sent: Sent, at: Date, start: boolean) => update(db, memberId, sent, at, start),
    remove: (memberId: string): Promise<void> => remove(db, memberId),
    sharedIn: async (groupId: string, seasonId: string): Promise<Shared[]> => {
      const result = await db.query(
        `SELECT w.member_id, w.counts FROM weight_shares w JOIN members m ON m.id = w.member_id
          WHERE m.group_id = $1 AND m.left_at IS NULL AND w.season_id = $2`,
        [groupId, seasonId],
      );
      return result.rows.map((row) => {
        const parsed = SharedRow.parse(row);
        return { memberId: parsed.member_id, counts: parsed.counts };
      });
    },
    expire: async (at: Date): Promise<number> => (await db.query(EXPIRED, [at, KEPT_AFTER_SEASON_DAYS])).rows.length,
  });
}
