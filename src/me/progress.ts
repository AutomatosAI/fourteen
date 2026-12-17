// Me's progress (the owner's 17 Dec ask): the person's own week scores over the season, and their
// bests as tiles: best week score, longest dry streak, most sessions in a week, crowns won. Every
// figure is the server's (GET /v1/boards `history` and `people`): the app counts nothing (R6). The
// person sees their own series even when they share nothing with the group: the server always
// sends the caller's. Null from an older server or before the season's first week. Pure.

import type { Boards } from '../boards/schemas';
import { PROGRESS_COPY } from './strings';

export type YourWeeks = Readonly<{
  values: readonly (number | null)[];
  weeks: readonly number[];
  /** This week's index: drawn full, its label in bold. */
  marked: number | null;
  summary: string;
}>;

export type Best = Readonly<{
  key: string;
  value: string;
  label: string;
  /** The same figure, for the dot numerals; null when there is none yet. */
  figure: number | null;
  /** A word beside the numerals ("days"), where the figure needs one. */
  unit?: string;
}>;

/** This week's index among the weeks, or null. */
function markedOf(boards: Boards, weeks: readonly number[]): number | null {
  const at = boards.week === null ? -1 : weeks.indexOf(boards.week.number);
  return at === -1 ? null : at;
}

/** The person's week scores, week by week, or null with no history or no week begun. */
export function yourWeeksOf(boards: Boards | undefined): YourWeeks | null {
  const history = boards?.history;
  const you = history?.people.find((person) => person.you);
  if (boards === undefined || history == null || you === undefined) return null;
  if (history.weeks.length === 0) return null;
  const byWeek = new Map(you.weeks.map((point) => [point.week, point.score]));
  const weeks = history.weeks.map((week) => week.number);
  const values = weeks.map((week) => byWeek.get(week) ?? null);
  const points = weeks.map((week, index) => PROGRESS_COPY.weekPoint(week, values[index] ?? null));
  const summary = PROGRESS_COPY.weeksSummary(points);
  return { values, weeks, marked: markedOf(boards, weeks), summary };
}

/** A week picked on Your weeks, in words. */
export function weekPicked(chart: YourWeeks, index: number): string {
  return PROGRESS_COPY.weekPicked(
    chart.weeks[index] ?? 0,
    chart.values[index] ?? null,
    index === chart.marked,
  );
}

const shown = (value: number | null): string =>
  value === null ? PROGRESS_COPY.none : String(value);

/**
 * The bests, or none from an older server. The dry streak only for a person doing dry days; the
 * crowns are every week they held it, alone or shared.
 */
export function bestsOf(boards: Boards | undefined, doingDry: boolean): readonly Best[] {
  const bests = boards?.history?.bests;
  if (bests == null) return [];
  const you = boards?.people.find((person) => person.you);
  const crowns = you === undefined ? null : you.crowns.won + you.crowns.shared;
  const streak: Best[] = doingDry
    ? [
        {
          key: 'streak',
          value: PROGRESS_COPY.days(bests.dryStreak),
          label: PROGRESS_COPY.longestStreak,
          figure: bests.dryStreak,
          unit: PROGRESS_COPY.daysUnit(bests.dryStreak),
        },
      ]
    : [];
  const tile = (key: string, figure: number | null, label: string): Best => ({
    key,
    figure,
    value: shown(figure),
    label,
  });
  return [
    tile('week', bests.weekScore, PROGRESS_COPY.bestWeek),
    ...streak,
    tile('sessions', bests.sessionsInAWeek, PROGRESS_COPY.mostSessions),
    tile('crowns', crowns, PROGRESS_COPY.crownsWon),
  ];
}
