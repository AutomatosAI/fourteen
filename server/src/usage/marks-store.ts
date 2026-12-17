// The weekly marks (PRD-004 US-417; docs/api.md, "The weekly counts"): one row a membership and week,
// its Monday on the group's clock, with four yes-or-no marks and nothing else. No time, no answer, no
// type and no words is kept. Every row read is checked with zod; every statement is parameterised (a
// mark's column comes from MARK_COLUMNS, never from a request).
//
// Nobody is marked who has not agreed to the wording that names the marks (MORE_CONSENT_VERSION, on
// record in both places), who turned "Count me in Fourteen's totals" off, or whose delete all has
// begun. One read decides whether anything is to be written, and after a person's first call of the
// week nothing is. A write holds the person's row, then their memberships' in group id order, so a
// switch turned off, a leaving or a delete all running at the same moment leaves no mark behind it.

import { z } from 'zod';

import { GATE_CONSENT_VERSIONS, MORE_CONSENT_VERSION } from '../consent/store.js';
import type { Db, Queryable } from '../people/db.js';
import type { PersonId } from '../people/ids.js';

const MARK_COLUMNS = Object.freeze({
  opened: 'opened',
  checkedIn: 'checked_in',
  answeredDry: 'answered_dry',
  usedCoach: 'used_coach',
} as const);
export type Mark = keyof typeof MARK_COLUMNS;

/** The wordings that name the marks. */
export const COUNTED_CONSENT_VERSIONS: readonly string[] = Object.freeze(GATE_CONSENT_VERSIONS.filter((version) => version >= MORE_CONSENT_VERSION));

/** What the person did in the week `at` falls in: in every group of theirs, or only in `groupIds`. */
export type Marking = Readonly<{ personId: PersonId; mark: Mark; at: Date; groupIds?: readonly string[] }>;

export interface MarksStore {
  /** Sets the mark for the week in each of the groups, where the person is counted and it is not set. */
  mark(marking: Marking): Promise<void>;
  /** The person's "Count me in Fourteen's totals": on until they turn it off. */
  isCounting(personId: PersonId): Promise<boolean>;
  /** Turns it on or off. Off deletes every mark the person has. */
  setCounting(personId: PersonId, on: boolean, at: Date): Promise<void>;
}

/** The person's current memberships, and the Monday of the week $2 falls in on each group's clock. */
const MEMBERSHIPS = `
  SELECT m.id AS member_id, date_trunc('week', $2::timestamptz AT TIME ZONE g.time_zone)::date AS week
    FROM members m JOIN groups g ON g.id = m.group_id
   WHERE m.person_id = $1 AND m.left_at IS NULL AND ($3::uuid[] IS NULL OR m.group_id = ANY($3))`;

async function isDue(db: Queryable, marking: Marking, params: readonly unknown[]): Promise<boolean> {
  const found = await db.query(
    `SELECT 1 FROM (${MEMBERSHIPS}) w
      WHERE NOT EXISTS (SELECT 1 FROM usage_marks k
                         WHERE k.member_id = w.member_id AND k.week = w.week AND k.${MARK_COLUMNS[marking.mark]})
        AND EXISTS (SELECT 1 FROM people p WHERE p.id = $1 AND p.erasing_at IS NULL AND NOT p.counting_off)
        AND EXISTS (SELECT 1 FROM consents c
                     WHERE c.person_id = $1 AND c.version = ANY($4::text[]) AND c.automatos_recorded_at IS NOT NULL)
      LIMIT 1`,
    [...params, [...COUNTED_CONSENT_VERSIONS]],
  );
  return found.rows.length > 0;
}

async function mark(db: Db, marking: Marking): Promise<void> {
  const params = [marking.personId, marking.at, marking.groupIds === undefined ? null : [...marking.groupIds]];
  if (!(await isDue(db, marking, params))) return;
  const column = MARK_COLUMNS[marking.mark];
  await db.transaction(async (tx) => {
    const counted = await tx.query('SELECT 1 FROM people WHERE id = $1 AND erasing_at IS NULL AND NOT counting_off FOR SHARE', [marking.personId]);
    if (counted.rows.length === 0) return;
    await tx.query(
      `INSERT INTO usage_marks (member_id, week, ${column})
       SELECT member_id, week, true FROM (${MEMBERSHIPS} ORDER BY m.group_id FOR SHARE OF m) held
       ON CONFLICT (member_id, week) DO UPDATE SET ${column} = true`,
      params,
    );
  });
}

async function setCounting(db: Db, personId: PersonId, on: boolean, at: Date): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.query(
      `UPDATE people SET counting_off = NOT $2::boolean,
              counting_since = CASE WHEN $2::boolean AND counting_off THEN $3::timestamptz ELSE counting_since END
        WHERE id = $1`,
      [personId, on, at],
    );
    if (!on) await tx.query('DELETE FROM usage_marks WHERE member_id IN (SELECT id FROM members WHERE person_id = $1)', [personId]);
  });
}

export function createMarksStore(db: Db): MarksStore {
  return Object.freeze({
    mark: (marking: Marking) => mark(db, marking),
    isCounting: async (personId: PersonId): Promise<boolean> => {
      const found = await db.query('SELECT NOT EXISTS (SELECT 1 FROM people WHERE id = $1 AND counting_off) AS counting', [personId]);
      return z.object({ counting: z.boolean() }).parse(found.rows[0]).counting;
    },
    setCounting: (personId: PersonId, on: boolean, at: Date) => setCounting(db, personId, on, at),
  });
}
