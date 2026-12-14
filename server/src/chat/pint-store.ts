// The pint button's presses (pint_presses): every press is kept, with the day it fell on in the
// group's zone and whom the person chose to tell. Nothing else is built on them yet, beyond the
// next morning's follow-up (GET /v1/today) and the hourly cap on Auto's answers. A press is kept
// only while the membership has not ended (groups/current-member.ts).

import { randomUUID } from 'node:crypto';

import { z } from 'zod';

import { CURRENT_MEMBER, MembershipEnded } from '../groups/current-member.js';
import type { Db } from '../people/db.js';

export const PINT_TELLS = ['auto', 'group'] as const;
export type PintTell = (typeof PINT_TELLS)[number];

export type Press = Readonly<{ memberId: string; at: Date; day: string; tell: PintTell }>;

export interface PintStore {
  record(press: Press): Promise<void>;
  /** The member's presses after `since`. */
  pressesSince(memberId: string, since: Date): Promise<number>;
  /** The time of the member's latest press on `day` not yet acknowledged, or null. */
  followUpOf(memberId: string, day: string): Promise<Date | null>;
  /** Acknowledges every press before `today`. */
  acknowledge(memberId: string, today: string, at: Date): Promise<void>;
}

const CountRow = z.object({ count: z.number().int() });
const PressedRow = z.object({ pressed_at: z.date() });

export function createPintStore(db: Db): PintStore {
  return Object.freeze({
    record: async (press: Press): Promise<void> => {
      const kept = await db.query(
        `${CURRENT_MEMBER}
         INSERT INTO pint_presses (id, member_id, pressed_at, day, tell)
         SELECT $2::uuid, current.id, $3::timestamptz, $4::date, $5::text FROM current RETURNING id`,
        [press.memberId, randomUUID(), press.at, press.day, press.tell],
      );
      if (kept.rows.length === 0) throw new MembershipEnded();
    },
    pressesSince: async (memberId: string, since: Date): Promise<number> => {
      const result = await db.query('SELECT count(*)::int AS count FROM pint_presses WHERE member_id = $1 AND pressed_at > $2', [
        memberId,
        since,
      ]);
      return CountRow.parse(result.rows[0]).count;
    },
    followUpOf: async (memberId: string, day: string): Promise<Date | null> => {
      const result = await db.query(
        `SELECT pressed_at FROM pint_presses WHERE member_id = $1 AND day = $2 AND acknowledged_at IS NULL
          ORDER BY pressed_at DESC LIMIT 1`,
        [memberId, day],
      );
      const [row] = result.rows;
      return row === undefined ? null : PressedRow.parse(row).pressed_at;
    },
    acknowledge: async (memberId: string, today: string, at: Date): Promise<void> => {
      await db.query(
        'UPDATE pint_presses SET acknowledged_at = $3 WHERE member_id = $1 AND day < $2 AND acknowledged_at IS NULL',
        [memberId, today, at],
      );
    },
  });
}
