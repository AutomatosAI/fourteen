// Who is training now (PRD-004 US-413; docs/api.md, "Training now"): one row a membership whose group
// was told, with when the person started (training_now), and when the person's groups were last
// pushed about a start (people.training_told_at). Every row read is checked with zod; every
// statement is parameterised.
//
// A start is one transaction: the person's row, then their memberships' rows in group id order. The
// person's row comes first, so of two starts at once only one finds the 3 hours over. A membership
// that has ended, or no longer tells its group by then, is passed over. The rows go when the switch goes
// off (groups/switches.ts), with the membership (groups/leaving.ts), and after TRAINING_KEPT_MS by
// the jobs, which also empty the person's last push once its 3 hours are over.

import { z } from 'zod';

import type { Db, Queryable } from '../people/db.js';
import type { PersonId } from '../people/ids.js';

const MINUTE_MS = 60_000;
/** Today shows a start for this long. */
export const TRAINING_SHOWN_MS = 90 * MINUTE_MS;
/** A start is deleted this long after it. */
export const TRAINING_KEPT_MS = 120 * MINUTE_MS;
/** A person's starts are pushed at most once in this long. */
export const TRAINING_PUSH_GAP_MS = 180 * MINUTE_MS;

/** The groups a start was told to, in group id order, and whether it is to be pushed. */
export type Started = Readonly<{ groupIds: readonly string[]; push: boolean }>;

const NOWHERE: Started = Object.freeze({ groupIds: Object.freeze([]), push: false });

export interface TrainingStore {
  /** The person has started: told to each of `groupIds` where their membership is current and the
   * switch is on. `push` is false within 3 hours of the last start pushed. */
  start(personId: PersonId, groupIds: readonly string[], at: Date): Promise<Started>;
  /** The memberships in the group with a start after `since`, the earliest start first. */
  startedIn(groupId: string, since: Date): Promise<string[]>;
  /** Deletes the starts older than TRAINING_KEPT_MS, and empties the pushes past their gap: the starts deleted. */
  forget(at: Date): Promise<number>;
}

const DueRow = z.object({ due: z.boolean() });
const MemberRow = z.object({ id: z.string(), group_id: z.string() });
const StartedRow = z.object({ member_id: z.string() });

const before = (at: Date, ms: number): Date => new Date(at.getTime() - ms);

async function toldIn(tx: Queryable, personId: PersonId, groupIds: readonly string[], at: Date): Promise<string[]> {
  const found = await tx.query(
    `SELECT id, group_id FROM members
      WHERE person_id = $1 AND group_id = ANY($2::uuid[]) AND left_at IS NULL AND tell_on_start
        AND shares_check_ins AND stepped_back_at IS NULL
      ORDER BY group_id FOR UPDATE`,
    [personId, [...groupIds]],
  );
  const members = found.rows.map((row) => MemberRow.parse(row));
  if (members.length === 0) return [];
  await tx.query(
    `INSERT INTO training_now (member_id, started_at) SELECT unnest($1::uuid[]), $2
     ON CONFLICT (member_id) DO UPDATE SET started_at = EXCLUDED.started_at`,
    [members.map((member) => member.id), at],
  );
  return members.map((member) => member.group_id);
}

async function start(db: Db, personId: PersonId, groupIds: readonly string[], at: Date): Promise<Started> {
  if (groupIds.length === 0) return NOWHERE;
  return db.transaction(async (tx) => {
    const person = await tx.query(
      `SELECT (training_told_at IS NULL OR training_told_at <= $2) AS due FROM people
        WHERE id = $1 AND erasing_at IS NULL FOR NO KEY UPDATE`,
      [personId, before(at, TRAINING_PUSH_GAP_MS)],
    );
    const [row] = person.rows;
    if (row === undefined) return NOWHERE;
    const told = await toldIn(tx, personId, groupIds, at);
    const push = told.length > 0 && DueRow.parse(row).due;
    if (push) await tx.query('UPDATE people SET training_told_at = $2 WHERE id = $1', [personId, at]);
    return { groupIds: told, push };
  });
}

export function createTrainingStore(db: Db): TrainingStore {
  return Object.freeze({
    start: (personId: PersonId, groupIds: readonly string[], at: Date) => start(db, personId, groupIds, at),
    startedIn: async (groupId: string, since: Date): Promise<string[]> => {
      const found = await db.query(
        `SELECT t.member_id FROM training_now t JOIN members m ON m.id = t.member_id
          WHERE m.group_id = $1 AND m.left_at IS NULL AND t.started_at > $2
          ORDER BY t.started_at, t.member_id`,
        [groupId, since],
      );
      return found.rows.map((row) => StartedRow.parse(row).member_id);
    },
    forget: async (at: Date): Promise<number> => {
      const deleted = await db.query('DELETE FROM training_now WHERE started_at <= $1 RETURNING member_id', [before(at, TRAINING_KEPT_MS)]);
      await db.query('UPDATE people SET training_told_at = NULL WHERE training_told_at <= $1', [before(at, TRAINING_PUSH_GAP_MS)]);
      return deleted.rows.length;
    },
  });
}
