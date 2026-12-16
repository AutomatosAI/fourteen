// No group waits for a date (docs/api.md, "A season that starts any day"): while a group's season is
// still to come and none is running, a warm-up runs, so check-ins, the dry question, the boards and
// the challenge work from the day the group is made. It is a season from today on the group's clock
// to the day before the one to come, at most 92 days, the targets proposed and no forfeit; the
// season to come then starts at nothing. Its row says so (`warm_up`), and it may be one day long
// (a group made on a Sunday for the Monday): a season the owner picks is two days or more.
//
// fillGapIn adds it inside the transaction that starts a group, adds a season or moves one, and a
// job (startWarmUps, jobs.ts) does it for any gap that opens later: between two seasons, or after a
// warm-up that was not long enough. The group's row lock comes first and the gap is read after it,
// so two servers at once add one. It is added in the owner's name, so an app that sends the same
// warm-up itself is answered with this one.
//
// A warm-up never holds a day the owner wants for the season: when the season to come moves, the
// warm-up running gives up the days it takes (giveWayIn) and then runs to the day before it again
// (runUpToIn), keeping what was scored in it.

import { randomUUID } from 'node:crypto';

import { z } from 'zod';

import type { AppDeps } from '../deps.js';
import { errorKindOf } from '../logger.js';
import type { Queryable } from '../people/db.js';
import { addDays } from '../scoring/calendar.js';
import { seasonStateOf } from '../scoring/weeks.js';
import { groupTodayOf, seasonsOf } from './current-season.js';
import { SEASON_MAX_DAYS } from './season.js';

type Dates = Readonly<{ startsOn: string; endsOn: string }>;

const OwnerRow = z.object({ person_id: z.string() });
const IdRow = z.object({ id: z.string() });

/** A warm-up from `startsOn` to the day before the season to come, at most 92 days. */
export function warmUpBefore(comingStartsOn: string, startsOn: string): Dates {
  const dayBefore = addDays(comingStartsOn, -1);
  const longest = addDays(startsOn, SEASON_MAX_DAYS - 1);
  return { startsOn, endsOn: dayBefore < longest ? dayBefore : longest };
}

/** Starts the warm-up when the group waits for its season; true when one was added. */
export async function fillGapIn(tx: Queryable, groupId: string, at: Date): Promise<boolean> {
  const today = await groupTodayOf(tx, groupId, at, true);
  if (today === null) return false;
  const { current } = await seasonsOf(tx, groupId, today);
  if (seasonStateOf(current, today) !== 'before') return false;
  const owner = await tx.query(`SELECT person_id FROM members WHERE group_id = $1 AND role = 'owner' AND left_at IS NULL`, [groupId]);
  const [row] = owner.rows;
  if (row === undefined) return false;
  const dates = warmUpBefore(current.startsOn, today);
  await tx.query(
    `INSERT INTO seasons (id, group_id, starts_on, ends_on, added_at, added_by, warm_up) VALUES ($1, $2, $3, $4, $5, $6, true)`,
    [randomUUID(), groupId, dates.startsOn, dates.endsOn, at, OwnerRow.parse(row).person_id],
  );
  return true;
}

/** Before the season to come moves to `startsOn`: the warm-up gives up the days it will take, or goes. */
export async function giveWayIn(tx: Queryable, warmUp: Dates & Readonly<{ id: string }>, startsOn: string): Promise<void> {
  if (startsOn <= warmUp.startsOn) await tx.query('DELETE FROM seasons WHERE id = $1', [warmUp.id]);
  else if (startsOn <= warmUp.endsOn) await tx.query('UPDATE seasons SET ends_on = $2 WHERE id = $1', [warmUp.id, addDays(startsOn, -1)]);
}

/** After it moved: the warm-up, if it is still there, runs to the day before it. */
export async function runUpToIn(tx: Queryable, warmUp: Dates & Readonly<{ id: string }>, startsOn: string): Promise<void> {
  await tx.query('UPDATE seasons SET ends_on = $2 WHERE id = $1', [warmUp.id, warmUpBefore(startsOn, warmUp.startsOn).endsOn]);
}

/** The groups that wait at `at`: a season to come and none holding today, each on its own clock. */
export async function waitingGroups(db: Queryable, at: Date): Promise<string[]> {
  const result = await db.query(
    `SELECT g.id FROM groups g CROSS JOIN LATERAL (SELECT ($1::timestamptz AT TIME ZONE g.time_zone)::date AS today) clock
      WHERE EXISTS (SELECT 1 FROM seasons s WHERE s.group_id = g.id AND s.starts_on > clock.today)
        AND NOT EXISTS (SELECT 1 FROM seasons s WHERE s.group_id = g.id AND clock.today BETWEEN s.starts_on AND s.ends_on)
      ORDER BY g.id`,
    [at],
  );
  return result.rows.map((row) => IdRow.parse(row).id);
}

/** One run of the job at `now`. One group's failure never stops the others. */
export async function startWarmUps(deps: Pick<AppDeps, 'groups' | 'log'>, now: Date): Promise<void> {
  for (const groupId of await deps.groups.waitingGroups(now)) {
    try {
      if (await deps.groups.fillGap(groupId, now)) deps.log.info('season.warm_up', { group: groupId });
    } catch (error) {
      deps.log.warn('job.failed', { group: groupId, call: 'warm-ups', kind: errorKindOf(error) });
    }
  }
}
