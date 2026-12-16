// A group's seasons, and which one is THE current season (docs/api.md, "A season that starts any
// day"). The definition lives in one place, the database's season_on(group, day)
// (migrations/1797206400006_fourteen-seasons.sql): the season holding the day; if none does, the
// earliest still to come; if none is to come, the last that ended. The day is the group's own: the
// server's clock read in the group's zone (scoring/calendar.ts), never UTC. Every reader of "the
// season" (the group, Today, the boards, the days, the invite, the jobs) comes through here.
//
// Around the current season (pure, from the list in date order):
// - the previous season is the one just before it: its last day can still be answered the morning
//   after while no other season has begun (scoring/streak.ts);
// - the next season is the one to come while the current one is running (GET /v1/groups/current).

import { z } from 'zod';

import type { Queryable } from '../people/db.js';
import { localDateOf } from '../scoring/calendar.js';
import { seasonStateOf } from '../scoring/weeks.js';

export type Season = Readonly<{
  id: string;
  startsOn: string;
  endsOn: string;
  sessionsTarget: number | null;
  dryDaysTarget: number | null;
  forfeit: string | null;
  /** When the owner added it; null for the season the group was started with. */
  addedAt: Date | null;
  /** The owner who added it; null for the first, and once that person has deleted their data. */
  addedBy: string | null;
  /** The server's own warm-up before a season to come (groups/warm-up.ts). */
  warmUp: boolean;
}>;

export type GroupSeasons = Readonly<{
  /** The group's date when this was read. */
  today: string;
  current: Season;
  /** Every season of the group, in date order. */
  all: readonly Season[];
}>;

const SeasonRow = z.object({
  id: z.string(),
  starts_on: z.string(),
  ends_on: z.string(),
  sessions_target: z.number().int().nullable(),
  dry_days_target: z.number().int().nullable(),
  forfeit: z.string().nullable(),
  added_at: z.date().nullable(),
  added_by: z.string().nullable(),
  warm_up: z.boolean(),
  current: z.boolean(),
});
const ZoneRow = z.object({ time_zone: z.string() });

export class SeasonMissing extends Error {
  constructor() {
    super('The group has no season.');
    this.name = 'SeasonMissing';
  }
}

function seasonOf(row: z.infer<typeof SeasonRow>): Season {
  return {
    id: row.id,
    startsOn: row.starts_on,
    endsOn: row.ends_on,
    sessionsTarget: row.sessions_target,
    dryDaysTarget: row.dry_days_target,
    forfeit: row.forfeit,
    addedAt: row.added_at,
    addedBy: row.added_by,
    warmUp: row.warm_up,
  };
}

/** The group's seasons on its day `today`, the current one read through season_on. */
export async function seasonsOf(q: Queryable, groupId: string, today: string): Promise<GroupSeasons> {
  const result = await q.query(
    `SELECT id, starts_on::text AS starts_on, ends_on::text AS ends_on, sessions_target, dry_days_target, forfeit,
            added_at, added_by, warm_up, (id = season_on($1, $2::date)) AS current
       FROM seasons WHERE group_id = $1 ORDER BY starts_on`,
    [groupId, today],
  );
  const rows = result.rows.map((row) => SeasonRow.parse(row));
  const current = rows.find((row) => row.current);
  if (current === undefined) throw new SeasonMissing();
  return { today, current: seasonOf(current), all: rows.map(seasonOf) };
}

/** The group's date at `at` on its own clock; null when there is no such group. */
export async function groupTodayOf(q: Queryable, groupId: string, at: Date, lock = false): Promise<string | null> {
  const result = await q.query(`SELECT time_zone FROM groups WHERE id = $1${lock ? ' FOR UPDATE' : ''}`, [groupId]);
  const [row] = result.rows;
  return row === undefined ? null : localDateOf(at, ZoneRow.parse(row).time_zone);
}

const indexOfCurrent = (seasons: GroupSeasons): number => seasons.all.findIndex((one) => one.id === seasons.current.id);

/** The season just before `season` among `all` (in date order), or null. */
export function seasonBefore(all: readonly Season[], season: Season): Season | null {
  const index = all.findIndex((one) => one.id === season.id);
  return index > 0 ? (all[index - 1] ?? null) : null;
}

/** The season just before the current one, or null. */
export function previousOf(seasons: GroupSeasons): Season | null {
  return seasonBefore(seasons.all, seasons.current);
}

/** The season to come while the current one is running; null otherwise. */
export function nextOf(seasons: GroupSeasons): Season | null {
  if (seasonStateOf(seasons.current, seasons.today) !== 'running') return null;
  return seasons.all[indexOfCurrent(seasons) + 1] ?? null;
}
