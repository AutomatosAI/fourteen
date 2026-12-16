// The owner adds a season or moves one that has not started (docs/api.md, "A season that starts any
// day"; POST /v1/groups/current/seasons, PUT /v1/groups/current/seasons/{id}/dates).
//
// Each change is one transaction under the group's row lock (taken first, the order leaving takes):
// the caller is checked to be the owner still, the group's seasons are read on its own clock, the
// rules below are checked, and the row is written. The database holds the one rule that matters
// most on its own (seasons_apart: no two seasons of a group share a day), so two owners' taps
// racing get one change and one 409 season_overlaps whatever this code does.
//
// The rules, in order (seasonRefusalOf):
// - a first day before the group's today: 409 season_date_passed (the app's today was stale);
// - a day shared with another season: 409 season_overlaps;
// - while a season is to come (starts after today), the new one must come before it and start
//   today (the warm-up): anything else would make two seasons to come, and a group holds one
//   running and one to come (PRD-002 decision 6): 409 season_waiting.
// A move is only for a season that has not started: 409 season_started; 404 season_not_found for
// an id that is not one of the group's seasons.
//
// An add is safe to send again: dates equal to a season the same owner added are that season (the
// first answer was lost), answered as it stands with nothing written.
//
// The server's own warm-up (groups/warm-up.ts) runs whenever a group would wait for a season, and is
// never in the owner's way: the rules above pass over it, and a move of the season to come takes the
// days it wants from it.
//
// PATCH /v1/groups/current changes one season's targets and forfeit (patchTargetOf): the current
// one unless the owner names another by `seasonId`; one of the group's own, or 404
// season_not_found; never one that has ended and is no longer current (409 season_ended).

import { randomUUID } from 'node:crypto';

import { z } from 'zod';

import type { Queryable } from '../people/db.js';
import type { PersonId } from '../people/ids.js';
import { groupTodayOf, seasonsOf, type GroupSeasons, type Season } from './current-season.js';
import { giveWayIn, runUpToIn } from './warm-up.js';

export type SeasonDates = Readonly<{ startsOn: string; endsOn: string }>;

export type NewSeason = SeasonDates &
  Readonly<{ targets: Readonly<{ sessions: number | null; dryDays: number | null }>; forfeit: string | null }>;

export type SeasonRefusalReason =
  | 'owner_only'
  | 'before_today'
  | 'season_ended'
  | 'season_overlaps'
  | 'season_waiting'
  | 'season_started'
  | 'season_not_found';

export class SeasonRefusal extends Error {
  readonly reason: SeasonRefusalReason;

  constructor(reason: SeasonRefusalReason) {
    super(`Refused: ${reason}.`);
    this.name = 'SeasonRefusal';
    this.reason = reason;
  }
}

/** A change made: the season as it now stands, the group's today when it was made, and whether it
 * was an add sent again (nothing written). */
export type SeasonChange = Readonly<{ season: Season; today: string; again: boolean }>;

const EXCLUSION_VIOLATION = '23P01';
const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OwnerRow = z.object({ role: z.string() });

const overlaps = (a: SeasonDates, b: SeasonDates): boolean => a.startsOn <= b.endsOn && a.endsOn >= b.startsOn;

/** Why `dates` cannot go among the group's `others` on its day `today`, or null when they can. */
export function seasonRefusalOf(others: readonly SeasonDates[], dates: SeasonDates, today: string): SeasonRefusalReason | null {
  if (dates.startsOn < today) return 'before_today';
  if (others.some((other) => overlaps(other, dates))) return 'season_overlaps';
  const [toCome] = others.filter((other) => other.startsOn > today).sort((a, b) => (a.startsOn < b.startsOn ? -1 : 1));
  if (toCome === undefined) return null;
  return dates.endsOn < toCome.startsOn && dates.startsOn === today ? null : 'season_waiting';
}

/** The database's own refusal of an overlap, as the app is told it; anything else thrown on. */
function refusalOfDb(error: unknown): unknown {
  const { code, constraint } = (error ?? {}) as Readonly<{ code?: unknown; constraint?: unknown }>;
  return code === EXCLUSION_VIOLATION && constraint === 'seasons_apart' ? new SeasonRefusal('season_overlaps') : error;
}

/** Locks the group's row, checks the caller still owns it, and reads its seasons on its clock. */
async function lockedSeasons(tx: Queryable, groupId: string, ownerId: PersonId, at: Date): Promise<GroupSeasons> {
  const today = await groupTodayOf(tx, groupId, at, true);
  if (today === null) throw new SeasonRefusal('owner_only');
  const role = await tx.query('SELECT role FROM members WHERE group_id = $1 AND person_id = $2 AND left_at IS NULL', [
    groupId,
    ownerId,
  ]);
  const [row] = role.rows;
  if (row === undefined || OwnerRow.parse(row).role !== 'owner') throw new SeasonRefusal('owner_only');
  return seasonsOf(tx, groupId, today);
}

/** The seasons the owner picked: all but the server's own warm-ups. */
const pickedOf = (seasons: GroupSeasons): Season[] => seasons.all.filter((one) => !one.warmUp);

function refuseUnlessFits(others: readonly SeasonDates[], dates: SeasonDates, today: string): void {
  const refusal = seasonRefusalOf(others, dates, today);
  if (refusal !== null) throw new SeasonRefusal(refusal);
}

/** The season of the owner's group a PATCH changes: the current one, or the one named. */
export function patchTargetOf(seasons: GroupSeasons, seasonId: string | undefined): Season {
  if (seasonId === undefined) return seasons.current;
  const season = UUID_SHAPE.test(seasonId) ? seasons.all.find((one) => one.id === seasonId) : undefined;
  if (season === undefined) throw new SeasonRefusal('season_not_found');
  if (season.id !== seasons.current.id && season.endsOn < seasons.today) throw new SeasonRefusal('season_ended');
  return season;
}

/** The season this owner added with these dates: the add sent again. */
function sameAdd(seasons: GroupSeasons, ownerId: PersonId, dates: SeasonDates): Season | undefined {
  return seasons.all.find((one) => one.addedBy === ownerId && one.startsOn === dates.startsOn && one.endsOn === dates.endsOn);
}

/** Adds a season to the owner's group. */
export async function addSeasonIn(tx: Queryable, groupId: string, ownerId: PersonId, draft: NewSeason, at: Date): Promise<SeasonChange> {
  const seasons = await lockedSeasons(tx, groupId, ownerId, at);
  const again = sameAdd(seasons, ownerId, draft);
  if (again !== undefined) return { season: again, today: seasons.today, again: true };
  refuseUnlessFits(pickedOf(seasons), draft, seasons.today);
  const season: Season = {
    id: randomUUID(),
    startsOn: draft.startsOn,
    endsOn: draft.endsOn,
    sessionsTarget: draft.targets.sessions,
    dryDaysTarget: draft.targets.dryDays,
    forfeit: draft.forfeit,
    addedAt: at,
    addedBy: ownerId,
    warmUp: false,
  };
  try {
    await tx.query(
      `INSERT INTO seasons (id, group_id, starts_on, ends_on, sessions_target, dry_days_target, forfeit, added_at, added_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [season.id, groupId, season.startsOn, season.endsOn, season.sessionsTarget, season.dryDaysTarget, season.forfeit, at, ownerId],
    );
  } catch (error) {
    throw refusalOfDb(error);
  }
  return { season, today: seasons.today, again: false };
}

/** Moves a season of the owner's group that has not started to new dates. */
export async function moveSeasonIn(
  tx: Queryable,
  groupId: string,
  ownerId: PersonId,
  move: Readonly<{ seasonId: string; dates: SeasonDates }>,
  at: Date,
): Promise<SeasonChange> {
  const seasons = await lockedSeasons(tx, groupId, ownerId, at);
  const season = UUID_SHAPE.test(move.seasonId) ? seasons.all.find((one) => one.id === move.seasonId) : undefined;
  if (season === undefined) throw new SeasonRefusal('season_not_found');
  if (season.startsOn <= seasons.today) throw new SeasonRefusal('season_started');
  refuseUnlessFits(
    pickedOf(seasons).filter((one) => one.id !== season.id),
    move.dates,
    seasons.today,
  );
  const warmUp = seasons.current.warmUp ? seasons.current : null;
  try {
    if (warmUp !== null) await giveWayIn(tx, warmUp, move.dates.startsOn);
    await tx.query('UPDATE seasons SET starts_on = $2, ends_on = $3 WHERE id = $1', [season.id, move.dates.startsOn, move.dates.endsOn]);
    if (warmUp !== null) await runUpToIn(tx, warmUp, move.dates.startsOn);
  } catch (error) {
    throw refusalOfDb(error);
  }
  return { season: { ...season, ...move.dates }, today: seasons.today, again: false };
}
