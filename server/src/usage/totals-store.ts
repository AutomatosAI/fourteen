// The weekly totals (PRD-004 US-417; docs/api.md, "The weekly counts"): how many had each mark, by
// cohort (the Monday of the week a group was started), the group's size band and the week since it
// was started. No group, person or name is in one. Every row read is checked with zod; every
// statement is parameterised.
//
// A group's weeks are counted in one transaction holding the group's row: the counts are read, the
// marks deleted, the totals added to and the last week counted kept on the group. So a run twice, on
// two servers or after a crash counts a week once, and a late one counts every week it missed. The
// marks go before the totals are touched, and a group's totals are written oldest week first, so two
// groups counted at once never wait for each other.
//
// Who is counted in a week: the group's members now (not one who has left, or whose delete all has
// begun) who joined before it ended, had agreed to the wording that names the count by then, and had
// not turned it off, nor turned it back on only after it ended. The band is the size of the whole
// group, counted or not. A group with nobody counted adds nothing.

import { z } from 'zod';

import type { Db, Queryable } from '../people/db.js';
import { COUNTED_CONSENT_VERSIONS } from './marks-store.js';
import { cohortOf, lastFinalWeek, sizeBandOf, weekNumberOf, weeksDue } from './weeks.js';

const YEARS_KEPT = 2;

/** One cohort's week, its size bands added together. */
export type UsageRow = Readonly<{
  cohort: string;
  week: number;
  groups: number;
  members: number;
  opened: number;
  checkedIn: number;
  answeredDry: number;
  usedCoach: number;
}>;

export interface TotalsStore {
  /** The groups with a week that is final and not counted yet. */
  groupsDue(at: Date): Promise<string[]>;
  /** Counts the group's final weeks into the totals and deletes their marks: the weeks counted. */
  countGroup(groupId: string, at: Date): Promise<number>;
  /** Deletes the totals of weeks that ended two years ago or more: how many. */
  expire(at: Date): Promise<number>;
  /** Every total, its size bands added together, by cohort and then week. */
  read(): Promise<UsageRow[]>;
}

const GroupRow = z.object({ created_at: z.date(), time_zone: z.string(), counted_to: z.string().nullable() });
const CountRow = z.object({
  size: z.number(),
  members: z.number(),
  opened: z.number(),
  checked_in: z.number(),
  answered_dry: z.number(),
  used_coach: z.number(),
});
type Count = z.infer<typeof CountRow>;
const TotalRow = CountRow.omit({ size: true }).extend({ cohort: z.string(), week_number: z.number(), groups: z.number() });

/** $2 the week's Monday, $3 the group's zone: the week ends at the next Monday's midnight there. */
async function countOf(tx: Queryable, groupId: string, week: string, zone: string): Promise<Count> {
  const found = await tx.query(
    `WITH ended AS (SELECT (($2::date + 7)::timestamp AT TIME ZONE $3) AS at),
          held AS (
            SELECT k.opened, k.checked_in, k.answered_dry, k.used_coach,
                   NOT p.counting_off AND (p.counting_since IS NULL OR p.counting_since < ended.at)
                   AND EXISTS (SELECT 1 FROM consents c
                                WHERE c.person_id = p.id AND c.version = ANY($4::text[]) AND c.automatos_recorded_at < ended.at) AS counted
              FROM ended, members m
              JOIN people p ON p.id = m.person_id
              LEFT JOIN usage_marks k ON k.member_id = m.id AND k.week = $2::date
             WHERE m.group_id = $1 AND m.left_at IS NULL AND m.joined_at < ended.at AND p.erasing_at IS NULL)
     SELECT count(*)::int AS size,
            (count(*) FILTER (WHERE counted))::int AS members,
            (count(*) FILTER (WHERE counted AND opened))::int AS opened,
            (count(*) FILTER (WHERE counted AND checked_in))::int AS checked_in,
            (count(*) FILTER (WHERE counted AND answered_dry))::int AS answered_dry,
            (count(*) FILTER (WHERE counted AND used_coach))::int AS used_coach
       FROM held`,
    [groupId, week, zone, [...COUNTED_CONSENT_VERSIONS]],
  );
  return CountRow.parse(found.rows[0]);
}

async function addTotal(tx: Queryable, cohort: string, week: string, count: Count): Promise<void> {
  await tx.query(
    `INSERT INTO usage_totals AS t (cohort, size_band, week_number, groups, members, opened, checked_in, answered_dry, used_coach)
     VALUES ($1, $2, $3, 1, $4, $5, $6, $7, $8)
     ON CONFLICT (cohort, size_band, week_number) DO UPDATE
       SET groups = t.groups + 1, members = t.members + EXCLUDED.members, opened = t.opened + EXCLUDED.opened,
           checked_in = t.checked_in + EXCLUDED.checked_in, answered_dry = t.answered_dry + EXCLUDED.answered_dry,
           used_coach = t.used_coach + EXCLUDED.used_coach`,
    [cohort, sizeBandOf(count.size), weekNumberOf(week, cohort), count.members, count.opened, count.checked_in, count.answered_dry, count.used_coach],
  );
}

async function countWeeks(tx: Queryable, groupId: string, at: Date): Promise<number> {
  const found = await tx.query('SELECT created_at, time_zone, usage_counted_to::text AS counted_to FROM groups WHERE id = $1 FOR UPDATE', [groupId]);
  const [row] = found.rows;
  if (row === undefined) return 0; // deleted since: its weeks are in no total
  const group = GroupRow.parse(row);
  const cohort = cohortOf(group.created_at, group.time_zone);
  const last = lastFinalWeek(at, group.time_zone);
  const due = weeksDue(cohort, group.counted_to, last);
  if (due.length === 0) return 0;
  const counts: (readonly [string, Count])[] = [];
  for (const week of due) counts.push([week, await countOf(tx, groupId, week, group.time_zone)]);
  await tx.query('DELETE FROM usage_marks WHERE week <= $2 AND member_id IN (SELECT id FROM members WHERE group_id = $1)', [groupId, last]);
  for (const [week, count] of counts) if (count.members > 0) await addTotal(tx, cohort, week, count);
  await tx.query('UPDATE groups SET usage_counted_to = $2 WHERE id = $1', [groupId, last]);
  return due.length;
}

async function read(db: Db): Promise<UsageRow[]> {
  const found = await db.query(
    `SELECT cohort::text AS cohort, week_number, sum(groups)::int AS groups, sum(members)::int AS members, sum(opened)::int AS opened,
            sum(checked_in)::int AS checked_in, sum(answered_dry)::int AS answered_dry, sum(used_coach)::int AS used_coach
       FROM usage_totals GROUP BY 1, 2 ORDER BY 1, 2`,
  );
  return found.rows.map((row) => {
    const { cohort, week_number, groups, members, opened, checked_in, answered_dry, used_coach } = TotalRow.parse(row);
    return { cohort, week: week_number, groups, members, opened, checkedIn: checked_in, answeredDry: answered_dry, usedCoach: used_coach };
  });
}

export function createTotalsStore(db: Db): TotalsStore {
  return Object.freeze({
    groupsDue: async (at: Date): Promise<string[]> => {
      const found = await db.query(
        // Twelve hours back, so a week is the last one only from Monday's noon.
        `SELECT id FROM groups
          WHERE date_trunc('week', ($1::timestamptz AT TIME ZONE time_zone) - interval '12 hours')::date - 7
                > coalesce(usage_counted_to, date_trunc('week', created_at AT TIME ZONE time_zone)::date - 7)
          ORDER BY id`,
        [at],
      );
      return found.rows.map((row) => z.object({ id: z.string() }).parse(row).id);
    },
    countGroup: (groupId: string, at: Date) => db.transaction((tx) => countWeeks(tx, groupId, at)),
    expire: async (at: Date): Promise<number> => {
      const deleted = await db.query(
        `DELETE FROM usage_totals
          WHERE cohort + week_number * 7 <= (($1::timestamptz AT TIME ZONE 'UTC') - make_interval(years => $2))::date RETURNING 1`,
        [at, YEARS_KEPT],
      );
      return deleted.rows.length;
    },
    read: () => read(db),
  });
}
