// A league's table, worked out from its teams' days (docs/api.md, "Leagues"). Pure: the instant, each
// group's time zone and the counted members' records come in; nothing here reads a clock or a
// database. The week scores are the boards' own (scoring/group.ts): nothing here scores a day.
//
// A team's week: the mean of its counted members' week scores, each first put on a scale of 14
// (score ÷ outOf × 14), to one decimal. A counted member with no days in the week is left out, and
// with fewer than MIN_COUNTED left the team has no score that week, so a score never stands for one
// person. Scores are kept in tenths, so a total is the sum of the figures shown.
//
// A week is Monday to Sunday on each group's own clock. The group's week is its season's: when two
// of its seasons share the calendar week, the one holding the Sunday. A week outside every season, or
// not begun on the group's clock, has no score.
//
// What is the league's, not a group's (which weeks have begun, whether it has ended), is read over
// every team's clock, so a member of any team is given the same answer.

import { addDays, dayStateOf, localNowOf, type LocalNow } from '../scoring/calendar.js';
import { groupSeasonOf, type GroupSeason, type SeasonInput } from '../scoring/group.js';
import { onScoreBoard, type PersonRecord } from '../scoring/person.js';
import { crownOf, rankedOf, type Entry } from '../scoring/ranks.js';

const DAYS_PER_WEEK = 7;
/** What every counted member's week score is scaled to. */
const SCALE = 14;
const TENTHS = 10;
/** A team's week needs this many counted members with days in it, or it has no score. */
export const MIN_COUNTED = 2;
/** A crown needs somebody to win it from. */
const MIN_TEAMS = 2;

export type LeagueState = 'before' | 'running' | 'ended';

/** One team as it is scored: its group's clock and seasons, and the members who count. */
export type TeamInput = Readonly<{
  teamId: string;
  name: string;
  zone: string;
  seasons: readonly SeasonInput[];
  people: readonly PersonRecord[];
}>;

/** When a league is: its first Monday and how many weeks it runs. */
export type LeagueDates = Readonly<{ firstMonday: string; weeks: number }>;

export type LeagueInput = LeagueDates & Readonly<{ now: Date; teams: readonly TeamInput[] }>;

/** Every score and total in tenths. */
export type TableTeam = Readonly<{
  teamId: string;
  name: string;
  total: number;
  rank: number;
  crowns: number;
  weeks: readonly Readonly<{ week: string; score: number | null }>[];
}>;

export type LeagueTable = Readonly<{
  state: LeagueState;
  /** By rank; a shared rank in name order. */
  teams: readonly TableTeam[];
  crowns: readonly Readonly<{ week: string; teams: readonly string[] }>[];
}>;

/** The league's Mondays, in order. */
export function mondaysOf(dates: LeagueDates): string[] {
  return Array.from({ length: dates.weeks }, (_, index) => addDays(dates.firstMonday, index * DAYS_PER_WEEK));
}

const sundayOf = (monday: string): string => addDays(monday, DAYS_PER_WEEK - 1);

/** The league's last day. */
export function lastDayOf(dates: LeagueDates): string {
  return addDays(dates.firstMonday, dates.weeks * DAYS_PER_WEEK - 1);
}

/** Whether a league week is final: closed on every one of the clocks (Monday noon on the last). */
export function weekFinal(monday: string, zones: readonly string[], now: Date): boolean {
  return zones.length > 0 && zones.every((zone) => dayStateOf(sundayOf(monday), localNowOf(now, zone)) === 'closed');
}

/** Where the league stands, over every team's clock. */
export function leagueStateOf(dates: LeagueDates, zones: readonly string[], now: Date): LeagueState {
  if (!zones.some((zone) => localNowOf(now, zone).date >= dates.firstMonday)) return 'before';
  return weekFinal(addDays(lastDayOf(dates), 1 - DAYS_PER_WEEK), zones, now) ? 'ended' : 'running';
}

/** The season a calendar week is scored in: the one holding its Sunday, else the last one in it. */
function seasonForWeek(scored: readonly GroupScored[], monday: string): GroupScored | null {
  const sunday = sundayOf(monday);
  const inWeek = scored.filter(({ season }) => season.startsOn <= sunday && season.endsOn >= monday);
  return inWeek.find(({ season }) => season.endsOn >= sunday) ?? inWeek.at(-1) ?? null;
}

type GroupScored = Readonly<{ season: SeasonInput; group: GroupSeason }>;

/** A team's score for one calendar week, in tenths; null when fewer than two count in it. */
function weekTenthsOf(scored: readonly GroupScored[], monday: string): number | null {
  const found = seasonForWeek(scored, monday);
  const week = found?.group.weeks.find((one) => one.monday === monday);
  if (found === null || week === undefined) return null;
  const shares = found.group.people.flatMap(({ person, weeks }) => {
    const score = weeks.get(week.number);
    return score === undefined || !onScoreBoard(person) ? [] : [score.score / score.outOf];
  });
  if (shares.length < MIN_COUNTED) return null;
  const mean = shares.reduce((sum, share) => sum + share, 0) / shares.length;
  return Math.round(mean * SCALE * TENTHS);
}

function scoredOf(team: TeamInput, now: Date): GroupScored[] {
  return [...team.seasons]
    .sort((a, b) => (a.startsOn < b.startsOn ? -1 : 1))
    .map((season) => ({ season, group: groupSeasonOf({ season, zone: team.zone, now, people: team.people }) }));
}

type Weeks = ReadonlyMap<string, number | null>;

/** The week's entries for the crown: the teams with a score, by it. */
function entriesOf(teams: readonly TeamInput[], weeks: ReadonlyMap<string, Weeks>, monday: string): Entry[] {
  return teams.flatMap((team) => {
    const score = weeks.get(team.teamId)?.get(monday) ?? null;
    return score === null ? [] : [{ memberId: team.teamId, displayName: team.name, value: score }];
  });
}

function crownsOf(input: LeagueInput, weeks: ReadonlyMap<string, Weeks>, mondays: readonly string[]): LeagueTable['crowns'] {
  if (input.teams.length < MIN_TEAMS) return [];
  const zones = input.teams.map((team) => team.zone);
  return mondays.flatMap((monday, index) => {
    if (!weekFinal(monday, zones, input.now)) return [];
    const crown = crownOf(index + 1, entriesOf(input.teams, weeks, monday));
    return crown === null ? [] : [{ week: monday, teams: crown.holders }];
  });
}

const begunOn = (locals: readonly LocalNow[], monday: string): boolean => locals.some((local) => local.date >= monday);

/** The table as it stands. */
export function leagueTableOf(input: LeagueInput): LeagueTable {
  const locals = input.teams.map((team) => localNowOf(input.now, team.zone));
  const mondays = mondaysOf(input).filter((monday) => begunOn(locals, monday));
  const weeks = new Map(
    input.teams.map((team) => {
      const scored = scoredOf(team, input.now);
      return [team.teamId, new Map(mondays.map((monday) => [monday, weekTenthsOf(scored, monday)] as const))] as const;
    }),
  );
  const crowns = crownsOf(input, weeks, mondays);
  const scoresOf = (teamId: string) => mondays.map((week) => ({ week, score: weeks.get(teamId)?.get(week) ?? null }));
  const totals = input.teams.map((team) => ({
    memberId: team.teamId,
    displayName: team.name,
    value: scoresOf(team.teamId).reduce((sum, { score }) => sum + (score ?? 0), 0),
  }));
  const teams = rankedOf(totals).map(({ memberId: teamId, value: total, rank }) => ({
    teamId,
    name: input.teams.find((team) => team.teamId === teamId)?.name ?? '',
    total,
    rank,
    crowns: crowns.filter((crown) => crown.teams.includes(teamId)).length,
    weeks: scoresOf(teamId),
  }));
  return { state: leagueStateOf(input, input.teams.map((team) => team.zone), input.now), teams, crowns };
}

/** A figure in tenths as it is shown. */
export const shownOf = (tenths: number): number => tenths / TENTHS;
