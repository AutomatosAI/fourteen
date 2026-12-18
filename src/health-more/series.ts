// The figures Me's health charts draw (US-210, shown only to the person): a kind's figure on each of
// the last days (steps a day for 7, hours asleep a night and resting heart rate for 14), a missing
// day as no figure rather than a zero; kilometres in sessions for each of the last weeks (Monday
// on); and the person's usual range in the two weeks before the season began, the middle half of
// those days (the 25th to the 75th percentile), only once those weeks hold enough days to mean
// something (since.ts BEFORE_FLOOR). No verdict and no target: a band to set the days against.
// Days are the phone's own local dates (YYYY-MM-DD), compared as written. Pure.

import { addDays, mondayOf } from '../lib/calendar';
import type { DayFigure } from '../health/types';
import { BEFORE_FLOOR, windowsOf } from './since';

export const STEP_DAYS = 7;
export const NIGHTS = 14;
/** The days of Me's This month: the last thirty, to today. */
export const MONTH_DAYS = 30;
export const DISTANCE_WEEKS = 4;
const DAYS_A_WEEK = 7;
const LOW_QUARTILE = 0.25;
const HIGH_QUARTILE = 0.75;

export type Series = Readonly<{ days: readonly string[]; values: readonly (number | null)[] }>;
export type Band = Readonly<{ low: number; high: number }>;
export type WeekMetres = Readonly<{ startsOn: string; metres: number }>;
export type Session = Readonly<{ day: string; metres: number }>;

/** The last `count` dates to today, the oldest first. */
export function lastDays(today: string, count: number): readonly string[] {
  return Array.from({ length: count }, (_, index) => addDays(today, index - (count - 1)));
}

/** Each day's figure (the last one given for a day), or null for a day with none. */
export function seriesOn(figures: readonly DayFigure[], days: readonly string[]): Series {
  const byDay = new Map(figures.map((figure) => [figure.day, figure.value]));
  return { days, values: days.map((day) => byDay.get(day) ?? null) };
}

/** The last `count` days of a series: the week out of the two weeks read. */
export function lastOf(series: Series, count: number): Series {
  return { days: series.days.slice(-count), values: series.values.slice(-count) };
}

/** Metres in sessions on each day, a day with none as no figure. */
export function metresByDay(sessions: readonly Session[], days: readonly string[]): Series {
  const on = (day: string) => sessions.filter((session) => session.day === day);
  return {
    days,
    values: days.map((day) =>
      on(day).length === 0 ? null : on(day).reduce((sum, session) => sum + session.metres, 0),
    ),
  };
}

/** The value at a fraction through sorted values, between neighbours. */
function quantile(sorted: readonly number[], at: number): number {
  const place = (sorted.length - 1) * at;
  const below = Math.floor(place);
  const low = sorted[below] ?? 0;
  const high = sorted[Math.min(below + 1, sorted.length - 1)] ?? low;
  return low + (high - low) * (place - below);
}

/**
 * The middle half of the days in the two weeks before the season began, or null without the
 * season's first day or with figures on fewer than BEFORE_FLOOR of those days.
 */
export function usualBand(
  figures: readonly DayFigure[],
  startsOn: string | null,
  today: string,
): Band | null {
  if (startsOn === null) return null;
  const [from, to] = windowsOf(startsOn, today).before;
  const inside = figures.filter((figure) => figure.day >= from && figure.day <= to);
  if (new Set(inside.map((figure) => figure.day)).size < BEFORE_FLOOR) return null;
  const sorted = inside.map((figure) => figure.value).sort((a, b) => a - b);
  return { low: quantile(sorted, LOW_QUARTILE), high: quantile(sorted, HIGH_QUARTILE) };
}

/** The Mondays of the last `count` weeks to today's, the oldest first. */
export function weekStarts(today: string, count: number): readonly string[] {
  const monday = mondayOf(today);
  return Array.from({ length: count }, (_, index) =>
    addDays(monday, (index - (count - 1)) * DAYS_A_WEEK),
  );
}

/** The metres of the sessions in each week, a week with none as 0. */
export function metresByWeek(
  sessions: readonly Session[],
  starts: readonly string[],
): readonly WeekMetres[] {
  return starts.map((startsOn) => {
    const endsOn = addDays(startsOn, DAYS_A_WEEK - 1);
    const metres = sessions
      .filter((session) => session.day >= startsOn && session.day <= endsOn)
      .reduce((sum, session) => sum + session.metres, 0);
    return { startsOn, metres };
  });
}
