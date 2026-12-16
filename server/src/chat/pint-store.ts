// The pint button's presses (pint_presses): every press is kept, on the membership of the group it
// was pressed in, with the day it fell on in that group's zone and whom the person chose to tell.
// Nothing else is built on them, beyond the next morning's follow-up and the count of the last seven
// days' presses (GET /v1/today) and the caps on Auto's answers (routes/pint.ts). The caps, the follow-up and its acknowledging are the person's,
// across their groups (docs/api.md, "More than one group"): every read counts the presses of all
// the person's current memberships. A press is kept only while its membership has not ended
// (groups/current-member.ts), and only below the most a person's presses are kept in a window: the
// count is read under the locks on all the person's current member rows, taken in group id order
// (the order every write to several groups takes them), so two presses at once, in one group or two,
// never both pass it. `answered` marks the presses Auto answered.

import { randomUUID } from 'node:crypto';

import { z } from 'zod';

import { MembershipEnded } from '../groups/current-member.js';
import type { Db } from '../people/db.js';
import type { PersonId } from '../people/ids.js';

/** The person's presses: those of their current memberships ($1 the person). */
const PERSONS_PRESSES = 'member_id IN (SELECT id FROM members WHERE person_id = $1 AND left_at IS NULL)';

export const PINT_TELLS = ['auto', 'group'] as const;
export type PintTell = (typeof PINT_TELLS)[number];

export type Press = Readonly<{ personId: PersonId; memberId: string; at: Date; day: string; tell: PintTell }>;

/** At most `most` presses a member are kept in any `withinMs`. */
export type PressLimit = Readonly<{ most: number; withinMs: number }>;

/** The press's id (null when it was over the limit and not kept), and the member's presses kept in
 * the window before it. */
export type Recorded = Readonly<{ id: string | null; before: number }>;

export interface PintStore {
  /** Keeps the press, below the limit; throws MembershipEnded when the membership has ended. */
  record(press: Press, limit: PressLimit): Promise<Recorded>;
  /** The person's presses Auto answered after `since`, in any of their groups. */
  answeredSince(personId: PersonId, since: Date): Promise<number>;
  /** Marks the press as one Auto answers. */
  markAnswered(pressId: string): Promise<void>;
  /** The time of the person's latest press on `day` (in its group's zone) not yet acknowledged, in
   * any of their groups, or null. */
  followUpOf(personId: PersonId, day: string): Promise<Date | null>;
  /** Acknowledges every press of the person's before `today`, in every group. */
  acknowledge(personId: PersonId, today: string, at: Date): Promise<void>;
  /** The person's presses after `since`, across every membership of theirs (US-306's count). */
  pressesOfPersonSince(personId: PersonId, since: Date): Promise<number>;
}

const CountRow = z.object({ count: z.number().int() });
const IdRow = z.object({ id: z.string() });
const PressedRow = z.object({ pressed_at: z.date() });

function record(db: Db, press: Press, limit: PressLimit): Promise<Recorded> {
  return db.transaction(async (tx) => {
    const locked = await tx.query(
      'SELECT id FROM members WHERE person_id = $1 AND left_at IS NULL ORDER BY group_id FOR UPDATE',
      [press.personId],
    );
    if (!locked.rows.some((row) => IdRow.parse(row).id === press.memberId)) throw new MembershipEnded();
    const counted = await tx.query(`SELECT count(*)::int AS count FROM pint_presses WHERE ${PERSONS_PRESSES} AND pressed_at > $2`, [
      press.personId,
      new Date(press.at.getTime() - limit.withinMs),
    ]);
    const before = CountRow.parse(counted.rows[0]).count;
    if (before >= limit.most) return { id: null, before };
    const id = randomUUID();
    await tx.query('INSERT INTO pint_presses (id, member_id, pressed_at, day, tell) VALUES ($1, $2, $3, $4, $5)', [
      id,
      press.memberId,
      press.at,
      press.day,
      press.tell,
    ]);
    return { id, before };
  });
}

export function createPintStore(db: Db): PintStore {
  return Object.freeze({
    record: (press: Press, limit: PressLimit) => record(db, press, limit),
    answeredSince: async (personId: PersonId, since: Date): Promise<number> => {
      const result = await db.query(
        `SELECT count(*)::int AS count FROM pint_presses WHERE ${PERSONS_PRESSES} AND pressed_at > $2 AND answered`,
        [personId, since],
      );
      return CountRow.parse(result.rows[0]).count;
    },
    markAnswered: async (pressId: string): Promise<void> => {
      await db.query('UPDATE pint_presses SET answered = true WHERE id = $1', [pressId]);
    },
    followUpOf: async (personId: PersonId, day: string): Promise<Date | null> => {
      const result = await db.query(
        `SELECT pressed_at FROM pint_presses WHERE ${PERSONS_PRESSES} AND day = $2 AND acknowledged_at IS NULL
          ORDER BY pressed_at DESC LIMIT 1`,
        [personId, day],
      );
      const [row] = result.rows;
      return row === undefined ? null : PressedRow.parse(row).pressed_at;
    },
    pressesOfPersonSince: async (personId: PersonId, since: Date): Promise<number> => {
      const result = await db.query(
        `SELECT count(*)::int AS count FROM pint_presses p JOIN members m ON m.id = p.member_id
          WHERE m.person_id = $1 AND p.pressed_at > $2`,
        [personId, since],
      );
      return CountRow.parse(result.rows[0]).count;
    },
    acknowledge: async (personId: PersonId, today: string, at: Date): Promise<void> => {
      await db.query(
        `UPDATE pint_presses SET acknowledged_at = $3 WHERE ${PERSONS_PRESSES} AND day < $2 AND acknowledged_at IS NULL`,
        [personId, today, at],
      );
    },
  });
}
