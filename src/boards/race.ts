// The charts over the boards, as numbers and words (the components draw them): the season race (a
// line a person, week by week, by week score or by the season's total through each week, a crown on
// each week's holders) and this week split into its three parts. Every figure is the server's
// (`history`, `crowns`): the app works out no score (R6). A person is on a chart only when the server
// sent their series: the caller always, another member only while on the score board. The order of
// the week's split is the server's week score board, the caller after it when not on it. Pure.

import type { BoardPerson, Boards, HistoryPerson, Points } from './schemas';
import { BOARDS_COPY, CHART_WORDS } from './strings';

export type RaceMode = 'week' | 'total';

export type RaceLine = Readonly<{
  key: string;
  name: string;
  you: boolean;
  values: readonly (number | null)[];
}>;

export type Race = Readonly<{
  weeks: readonly number[];
  lines: readonly RaceLine[];
  /** Each week's crown by its index, with its holders that have a line. */
  crowns: readonly Readonly<{ index: number; keys: readonly string[] }>[];
}>;

/** The fixed top of a week score's axis. */
export const WEEK_TOP = 14;

const nameOf = (people: ReadonlyMap<string, BoardPerson>, entry: HistoryPerson): string =>
  entry.you ? BOARDS_COPY.you : (people.get(entry.memberId)?.displayName ?? '');

/** The race, or null with no history (an older server) or no week begun yet. */
export function raceOf(boards: Boards, mode: RaceMode): Race | null {
  const history = boards.history;
  if (history == null || history.weeks.length === 0) return null;
  const weeks = history.weeks.map((week) => week.number);
  const people = new Map(boards.people.map((person) => [person.memberId, person]));
  const lines = history.people.map((entry) => {
    const byWeek = new Map(entry.weeks.map((point) => [point.week, point]));
    return {
      key: entry.memberId,
      name: nameOf(people, entry),
      you: entry.you,
      values: weeks.map((week) => {
        const point = byWeek.get(week);
        if (point === undefined) return null;
        return mode === 'week' ? point.score : point.total;
      }),
    };
  });
  const keys = new Set(lines.map((line) => line.key));
  const crowns = boards.crowns.flatMap((crown) => {
    const index = weeks.indexOf(crown.week);
    const holders = crown.holders.filter((holder) => keys.has(holder));
    return index < 0 || holders.length === 0 ? [] : [{ index, keys: holders }];
  });
  return { weeks, lines, crowns };
}

const figure = (value: number | null | undefined): string =>
  value === null || value === undefined ? CHART_WORDS.noFigure : String(value);

const modeWords = (mode: RaceMode): string =>
  mode === 'week' ? CHART_WORDS.raceWeek : CHART_WORDS.raceTotal;

/** The whole race in words, for VoiceOver and TalkBack. */
export function raceSummary(race: Race, mode: RaceMode): string {
  const lines = race.lines.map((line) => CHART_WORDS.raceLine(line.name, line.values.map(figure)));
  return CHART_WORDS.raceSummary(modeWords(mode), race.weeks.length, lines);
}

/** One week of the race in words: each person's figure, and who holds its crown. */
export function racePicked(race: Race, index: number): string {
  const figures = race.lines.map((line) => `${line.name} ${figure(line.values[index])}`);
  const crown = race.crowns.find((one) => one.index === index);
  const holders =
    crown === undefined
      ? null
      : race.lines
          .filter((line) => crown.keys.includes(line.key))
          .map((line) => line.name)
          .join(' and ');
  return CHART_WORDS.racePicked(race.weeks[index] ?? 0, figures, holders);
}

export type SplitRow = Readonly<{
  key: string;
  name: string;
  you: boolean;
  score: number;
  outOf: number;
  points: Points;
}>;

/** This week's split, one row a person with a point this week, in the server's order. */
export function splitOf(boards: Boards): readonly SplitRow[] {
  const week = boards.week?.number;
  const history = boards.history;
  if (week === undefined || history == null) return [];
  const people = new Map(boards.people.map((person) => [person.memberId, person]));
  const rows = history.people.flatMap((entry) => {
    const point = entry.weeks.find((one) => one.week === week);
    if (point === undefined) return [];
    const row: SplitRow = {
      key: entry.memberId,
      name: nameOf(people, entry),
      you: entry.you,
      score: point.score,
      outOf: point.outOf,
      points: point.points,
    };
    return [row];
  });
  const order = boards.boards.week.score.map((entry) => entry.memberId);
  const at = (row: SplitRow) => (order.includes(row.key) ? order.indexOf(row.key) : order.length);
  return [...rows].sort((a, b) => at(a) - at(b));
}

/** A split row in words, for VoiceOver and TalkBack. */
export function splitLabel(row: SplitRow): string {
  const { dryDays, checkIns, target } = row.points;
  return CHART_WORDS.splitRow(row.name, row.score, row.outOf, dryDays, checkIns, target);
}
