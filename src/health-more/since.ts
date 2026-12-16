// "Since you stopped" (US-210): the last seven days' average beside the two weeks before the
// season began, for hours asleep and resting heart rate. Only the person sees it, in plain words
// with no verdict. It is worked out only when each side has enough days to mean something:
//
// - now: the seven days to today, never earlier than the season's first day, with a figure on at
//   least NOW_FLOOR of them (so it can show from the season's fourth day);
// - before: the fourteen days before the season's first day, with a figure on at least
//   BEFORE_FLOOR of them (half of them).
//
// Otherwise there is nothing to set side by side, and the card says so calmly. Days are the
// phone's own local dates (YYYY-MM-DD), compared as written. Pure.

import { addDays } from '../lib/calendar';
import type { DayFigure } from '../health/types';

export const NOW_DAYS = 7;
export const BEFORE_DAYS = 14;
/** Days with a figure the last week needs. */
export const NOW_FLOOR = 4;
/** Days with a figure the two weeks before the season need. */
export const BEFORE_FLOOR = 7;

export type SideBySide = Readonly<{ now: number; was: number }>;

/** The first and last date of each side, for a season starting on `startsOn`, on `today`. */
export function windowsOf(
  startsOn: string,
  today: string,
): Readonly<{ now: readonly [string, string]; before: readonly [string, string] }> {
  const weekStart = addDays(today, -(NOW_DAYS - 1));
  return {
    now: [weekStart > startsOn ? weekStart : startsOn, today],
    before: [addDays(startsOn, -BEFORE_DAYS), addDays(startsOn, -1)],
  };
}

function meanWithin(
  figures: readonly DayFigure[],
  [from, to]: readonly [string, string],
  floor: number,
): number | null {
  const inside = figures.filter((each) => each.day >= from && each.day <= to);
  const days = new Set(inside.map((each) => each.day));
  if (days.size < floor) return null;
  return inside.reduce((sum, each) => sum + each.value, 0) / inside.length;
}

/** The two averages, or null when the season has not begun or a side is short of days. */
export function sinceYouStopped(
  figures: readonly DayFigure[],
  startsOn: string,
  today: string,
): SideBySide | null {
  if (today < startsOn) return null;
  const windows = windowsOf(startsOn, today);
  const now = meanWithin(figures, windows.now, NOW_FLOOR);
  const was = meanWithin(figures, windows.before, BEFORE_FLOOR);
  return now === null || was === null ? null : { now, was };
}

/**
 * The last seven days' average to today (the same days and the same floor as the "now" side
 * above, with no season to start from): what "Let coaches see my week" sends (src/coach-week).
 * Null with figures on fewer than NOW_FLOOR of the days.
 */
export function lastWeekMean(figures: readonly DayFigure[], today: string): number | null {
  return meanWithin(figures, [addDays(today, -(NOW_DAYS - 1)), today], NOW_FLOOR);
}
