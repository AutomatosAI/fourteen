// Reading leagues (migrations/1797724800002_fourteen-leagues-and-goal.sql). Every row is checked with
// zod, every statement is parameterised, and each takes a Queryable, so a change (leagues/changes.ts)
// reads again under its locks with the same words.
//
// A group's league is the one its current place is in: not one it left, and not an ended one it has
// moved on from. Its teams are every group still in it, the ones that have moved on since it ended
// included. The team that runs it (its group's owner sees the code and may take a team out) is the
// one that joined first among those still playing it: the maker's, and the next one's once the
// maker's group has left or gone (`keeperOf`).
//
// What a table is scored by is four reads more, however many teams and members there are: the
// teams' seasons, the members who count, and their days (days/store.ts recordsBetween). A member whose
// delete all has begun is left out.

import { z } from 'zod';

import type { DayStore, MemberRef } from '../days/store.js';
import { sharingOf } from '../groups/sharing.js';
import type { Queryable, Row } from '../people/db.js';
import type { SeasonInput } from '../scoring/group.js';
import { peopleForCoach } from '../scoring/health-connect.js';
import type { PersonRecord } from '../scoring/person.js';
import { lastDayOf, leagueStateOf, leagueTableOf, type LeagueTable } from './score.js';

export const TEAMS_MAX = 8;

export type League = Readonly<{
  id: string;
  name: string;
  firstMonday: string;
  weeks: number;
  code: string;
  codeExpiresAt: Date;
}>;

/** A group in a league. `movedOn`: the league had ended and the group has begun or joined another. */
export type Team = Readonly<{
  teamId: string;
  groupId: string;
  /** The group's name now. */
  name: string;
  zone: string;
  joinedAs: string;
  joinedAt: Date;
  movedOn: boolean;
}>;

/** A group's league as its members see it: the league, its teams in the order they joined, and which is theirs. */
export type Held = Readonly<{ league: League; teams: readonly Team[]; teamId: string }>;

const LeagueRow = z.object({
  id: z.string(),
  name: z.string(),
  first_monday: z.string(),
  weeks: z.number().int(),
  code: z.string(),
  code_expires_at: z.date(),
});
const TeamRow = z.object({
  team_id: z.string(),
  group_id: z.string(),
  name: z.string(),
  time_zone: z.string(),
  joined_as: z.string(),
  joined_at: z.date(),
  moved_on: z.boolean(),
});
const PlaceRow = z.object({ team_id: z.string(), league_id: z.string() });
const SeasonRow = z.object({ group_id: z.string(), starts_on: z.string(), ends_on: z.string() });
const CountedRow = z.object({
  team_id: z.string(),
  member_id: z.string(),
  display_name: z.string(),
  joined_at: z.date(),
  shares_check_ins: z.boolean(),
  shares_dry_days: z.boolean(),
  stepped_back: z.boolean(),
});

export const LEAGUE_COLUMNS = 'id, name, first_monday::text AS first_monday, weeks, code, code_expires_at';
/** A group's place in the league it plays now. */
export const CURRENT_TEAM = 'left_at IS NULL AND moved_on_at IS NULL';

export function leagueOfRow(row: Row): League {
  const parsed = LeagueRow.parse(row);
  return {
    id: parsed.id,
    name: parsed.name,
    firstMonday: parsed.first_monday,
    weeks: parsed.weeks,
    code: parsed.code,
    codeExpiresAt: parsed.code_expires_at,
  };
}

/** The league by its id, its row locked for a change when asked; null when it has gone. */
export async function leagueById(q: Queryable, id: string, lock = false): Promise<League | null> {
  const found = await q.query(`SELECT ${LEAGUE_COLUMNS} FROM leagues WHERE id = $1${lock ? ' FOR UPDATE' : ''}`, [id]);
  return found.rows[0] === undefined ? null : leagueOfRow(found.rows[0]);
}

/** Where the group plays now: its team's id and the league's; null in none. */
export async function placeOf(q: Queryable, groupId: string): Promise<Readonly<{ teamId: string; leagueId: string }> | null> {
  const found = await q.query(`SELECT team_id, league_id FROM league_teams WHERE group_id = $1 AND ${CURRENT_TEAM}`, [groupId]);
  if (found.rows[0] === undefined) return null;
  const row = PlaceRow.parse(found.rows[0]);
  return { teamId: row.team_id, leagueId: row.league_id };
}

/** The league's teams, in the order they joined. */
export async function teamsOf(q: Queryable, leagueId: string): Promise<Team[]> {
  const found = await q.query(
    `SELECT t.team_id, t.group_id, g.name, g.time_zone, t.joined_as, t.joined_at, (t.moved_on_at IS NOT NULL) AS moved_on
       FROM league_teams t JOIN groups g ON g.id = t.group_id
      WHERE t.league_id = $1 AND t.left_at IS NULL
      ORDER BY t.seq`,
    [leagueId],
  );
  return found.rows.map((row) => {
    const parsed = TeamRow.parse(row);
    return {
      teamId: parsed.team_id,
      groupId: parsed.group_id,
      name: parsed.name,
      zone: parsed.time_zone,
      joinedAs: parsed.joined_as,
      joinedAt: parsed.joined_at,
      movedOn: parsed.moved_on,
    };
  });
}

export async function heldBy(q: Queryable, groupId: string): Promise<Held | null> {
  const place = await placeOf(q, groupId);
  if (place === null) return null;
  const league = await leagueById(q, place.leagueId);
  if (league === null) return null; // deleted between the two reads
  const teams = await teamsOf(q, league.id);
  return teams.some((team) => team.teamId === place.teamId) ? { league, teams, teamId: place.teamId } : null;
}

/** The team that runs the league, or null when nobody plays it any more. */
export function keeperOf(teams: readonly Team[]): Team | null {
  return teams.find((team) => !team.movedOn) ?? null;
}

export const zonesOf = (teams: readonly Team[]): string[] => teams.map((team) => team.zone);

/** Whether the league has ended on every team's clock. */
export const hasEnded = (league: League, teams: readonly Team[], now: Date): boolean =>
  leagueStateOf(league, zonesOf(teams), now) === 'ended';

async function seasonsIn(q: Queryable, teams: readonly Team[], from: string, to: string): Promise<ReadonlyMap<string, SeasonInput[]>> {
  const found = await q.query(
    `SELECT group_id, starts_on::text AS starts_on, ends_on::text AS ends_on FROM seasons
      WHERE group_id = ANY($1::uuid[]) AND starts_on <= $3::date AND ends_on >= $2::date ORDER BY starts_on`,
    [teams.map((team) => team.groupId), from, to],
  );
  const rows = found.rows.map((row) => SeasonRow.parse(row));
  return new Map(
    teams.map((team) => [
      team.groupId,
      rows
        .filter((row) => row.group_id === team.groupId)
        .map((row) => ({ startsOn: row.starts_on, endsOn: row.ends_on, forfeit: null, sessionsTarget: null, dryDaysTarget: null })),
    ]),
  );
}

type Counted = Readonly<{ teamId: string; member: MemberRef }>;

/** The members who count for the league's teams now, with what the group sees of each. */
async function countedIn(q: Queryable, teams: readonly Team[]): Promise<Counted[]> {
  const found = await q.query(
    `SELECT c.team_id, m.id AS member_id, p.display_name, m.joined_at, m.shares_check_ins, m.shares_dry_days,
            (m.stepped_back_at IS NOT NULL) AS stepped_back
       FROM league_counts c
       JOIN members m ON m.id = c.member_id AND m.left_at IS NULL
       JOIN people p ON p.id = m.person_id AND p.erasing_at IS NULL
      WHERE c.team_id = ANY($1::uuid[])
      ORDER BY m.id`,
    [teams.map((team) => team.teamId)],
  );
  return found.rows.map((row) => {
    const parsed = CountedRow.parse(row);
    // The two "tell" switches say nothing of who counts: only what sharingOf makes of the first two is used.
    const { checkIns, dryDays } = sharingOf({
      switches: { checkIns: parsed.shares_check_ins, dryDays: parsed.shares_dry_days, tellOnCheckIn: false, tellOnStart: false },
      steppedBack: parsed.stepped_back,
    });
    const member = { memberId: parsed.member_id, displayName: parsed.display_name, joinedAt: parsed.joined_at, shares: { checkIns, dryDays } };
    return { teamId: parsed.team_id, member };
  });
}

/** The league's table, and the same worked out without what was read from Health Connect: what a
 * coach may be told of it (scoring/health-connect.ts). One table twice when it gave none. */
export type Tables = Readonly<{ table: LeagueTable; forCoach: LeagueTable }>;

/** The league's tables at `now`. */
export async function tablesOf(q: Queryable, days: DayStore, league: League, teams: readonly Team[], now: Date): Promise<Tables> {
  const [from, to] = [league.firstMonday, lastDayOf(league)];
  const seasons = await seasonsIn(q, teams, from, to);
  const counted = await countedIn(q, teams);
  const records = await days.recordsBetween(counted.map(({ member }) => member), from, to);
  const teamOf = new Map(counted.map(({ teamId, member }) => [member.memberId, teamId] as const));
  const madeOf = (people: readonly PersonRecord[]): LeagueTable =>
    leagueTableOf({
      firstMonday: league.firstMonday,
      weeks: league.weeks,
      now,
      teams: teams.map((team) => ({
        teamId: team.teamId,
        name: team.name,
        zone: team.zone,
        seasons: seasons.get(team.groupId) ?? [],
        people: people.filter((record) => teamOf.get(record.memberId) === team.teamId),
      })),
    });
  const table = madeOf(records);
  const cut = peopleForCoach(records);
  return { table, forCoach: cut === records ? table : madeOf(cut) };
}
