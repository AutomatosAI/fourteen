// The league as the League view draws it, worked out from the server's answer (schemas.ts): where it
// stands in words, each team's row and the share of the longest bar it fills, the lines of the
// chart, and one week's scores with who took its crown. The server's order and ranks are kept as
// they came; nothing is counted, and a week with no score is "No score yet" whatever the reason. Pure.

import { dayAndMonth, longDate } from '../lib/calendar';
import { listInWords } from '../lib/words';
import type { League, Team } from './schemas';
import { LEAGUE_COPY } from './strings';

const DAYS_A_WEEK = 7;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** "10.5", "8": a score or a total, to one decimal only when it has one. */
export function scoreText(value: number): string {
  return String(Math.round(value * 10) / 10);
}

export function scoreWords(score: number | null | undefined): string {
  return score === null || score === undefined ? LEAGUE_COPY.noScore : scoreText(score);
}

/** 1 for the league's first week, by how many Mondays after it this one is. */
export function weekNumber(league: Pick<League, 'firstWeek'>, week: string): number {
  const days = (Date.parse(week) - Date.parse(league.firstWeek)) / MS_PER_DAY;
  return Math.round(days / DAYS_A_WEEK) + 1;
}

/** The weeks begun so far, by their Mondays: the same ones for every team. */
export function weeksOf(league: League): readonly string[] {
  return league.teams[0]?.weeks.map((each) => each.week) ?? [];
}

export function ownTeam(league: League): Team | null {
  return league.teams.find((team) => team.you) ?? null;
}

/** Those at the top of the table; none while nobody has scored. */
export function leaders(league: League): readonly Team[] {
  return league.teams.filter((team) => team.rank === 1 && team.total > 0);
}

/** "Week 2 of 4", "Starts on Monday 4 January", "Finished · 4 weeks". */
export function stateLine(league: League): string {
  if (league.state === 'before') return LEAGUE_COPY.startsOn(longDate(league.firstWeek));
  if (league.state === 'ended') return LEAGUE_COPY.ended(league.weeks);
  const last = weeksOf(league).at(-1);
  const week = last === undefined ? 1 : Math.min(weekNumber(league, last), league.weeks);
  return LEAGUE_COPY.weekOf(week, league.weeks);
}

/** "Lisbon Runners won it, on 38.4." once it has ended; null before, or when nobody scored. */
export function winnerLine(league: League): string | null {
  const first = leaders(league);
  if (league.state !== 'ended' || first.length === 0) return null;
  const names = listInWords(first.map((team) => team.name));
  return LEAGUE_COPY.wonBy(names, scoreText(first[0]?.total ?? 0), first.length > 1);
}

export type TableRow = Readonly<{
  teamId: string;
  name: string;
  you: boolean;
  /** null before the league starts: there is no order yet. */
  rank: number | null;
  total: number;
  shown: string;
  crowns: number;
  label: string;
}>;

function rowLabel(team: Team, started: boolean): string {
  const notes = [
    ...(team.you ? [LEAGUE_COPY.yourTeam.toLowerCase()] : []),
    ...(team.crowns > 0 ? [LEAGUE_COPY.crowns(team.crowns)] : []),
  ];
  if (!started) return [team.name, ...notes].join(', ');
  return LEAGUE_COPY.rowLabel(team.rank, team.name, notes, scoreText(team.total));
}

/** The table's rows, in the server's order. */
export function tableRows(league: League): readonly TableRow[] {
  const started = league.state !== 'before';
  return league.teams.map((team) => ({
    teamId: team.teamId,
    name: team.name,
    you: team.you,
    rank: started ? team.rank : null,
    total: team.total,
    shown: scoreText(team.total),
    crowns: team.crowns,
    label: rowLabel(team, started),
  }));
}

/** What a full bar stands for: the highest total, so the leader's bar is the whole width. */
export function barMost(league: League): number {
  return Math.max(1, ...league.teams.map((team) => team.total));
}

export type WeekScore = Readonly<{
  teamId: string;
  name: string;
  you: boolean;
  score: number | null;
  shown: string;
  crown: boolean;
  label: string;
}>;

/** One week, team by team in the table's order, with the crown beside those who took it. */
export function weekScores(league: League, week: string): readonly WeekScore[] {
  const holders = league.crowns.find((crown) => crown.week === week)?.teams ?? [];
  return league.teams.map((team) => {
    const score = team.weeks.find((each) => each.week === week)?.score ?? null;
    const crown = holders.includes(team.teamId);
    const shown = scoreWords(score);
    const { teamId, name, you } = team;
    const label = LEAGUE_COPY.scoreLabel(name, shown, crown);
    return { teamId, name, you, score, shown, crown, label };
  });
}

/** The week shown until one is picked: the latest with a score in it, else the latest. */
export function weekToShow(league: League): string {
  const weeks = weeksOf(league);
  const scored = weeks.filter((week) => weekScores(league, week).some((row) => row.score !== null));
  return scored.at(-1) ?? weeks.at(-1) ?? league.firstWeek;
}

/** "Week 2 · from 11 January". */
export function weekTitle(league: League, week: string): string {
  return LEAGUE_COPY.weekTitle(weekNumber(league, week), dayAndMonth(week));
}

/** Each week's crown by its place in the weeks, for the chart. */
export function crownsAt(
  league: League,
): readonly Readonly<{ index: number; keys: readonly string[] }>[] {
  const weeks = weeksOf(league);
  return league.crowns.flatMap((crown) => {
    const index = weeks.indexOf(crown.week);
    return index < 0 || crown.teams.length === 0 ? [] : [{ index, keys: crown.teams }];
  });
}

/** The chart in words, whole, for VoiceOver and TalkBack. */
export function chartSummary(league: League): string {
  const lines = league.teams.map((team) =>
    LEAGUE_COPY.chartLine(
      team.name,
      team.weeks.map((each) => scoreWords(each.score)),
    ),
  );
  return LEAGUE_COPY.chartSummary(weeksOf(league).length, lines);
}

/** One week of it in words. */
export function chartPicked(league: League, week: string): string {
  const scores = weekScores(league, week).map((each) => `${each.name} ${each.shown}`);
  return LEAGUE_COPY.chartPicked(weekNumber(league, week), scores);
}

/** The table with a team taken out, until it is read again: the old code opens it for nobody. */
export function withoutTeam(league: League, teamId: string): League {
  return {
    ...league,
    code: null,
    teams: league.teams.filter((team) => team.teamId !== teamId),
    crowns: league.crowns.map((crown) => ({
      ...crown,
      teams: crown.teams.filter((holder) => holder !== teamId),
    })),
  };
}
