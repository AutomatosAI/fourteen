// A season's weeks and where it stands. Pure. A week runs Monday to Sunday in the group's zone, cut
// to the season: January 2027's first week is Friday 1 to Sunday 3, and week 1 is the one the
// season starts in. A week is final once its last day has closed (the Monday after, at noon).
//
// Before the season starts there is no current week. While it runs, the current week is today's.
// Once it has ended the current week stays the season's last, so the last week's answers (open
// until noon the day after the season) and its scores are still what Today and the boards show.

import { addDays, dayOf, dayStateOf, mondayOf, type LocalNow } from './calendar.js';

const DAYS_PER_WEEK = 7;

export type SeasonDates = Readonly<{ startsOn: string; endsOn: string }>;

export type SeasonState = 'before' | 'running' | 'ended';

export type Week = Readonly<{
  number: number;
  /** The calendar Monday of the week (before the season's first day, for a short first week). */
  monday: string;
  startsOn: string;
  endsOn: string;
}>;

export function seasonStateOf(season: SeasonDates, today: string): SeasonState {
  if (today < season.startsOn) return 'before';
  return today > season.endsOn ? 'ended' : 'running';
}

export function inSeason(season: SeasonDates, date: string): boolean {
  return date >= season.startsOn && date <= season.endsOn;
}

const later = (a: string, b: string): string => (a > b ? a : b);
const earlier = (a: string, b: string): string => (a < b ? a : b);

/** Every week of the season, in order. */
export function weeksOf(season: SeasonDates): Week[] {
  const firstMonday = mondayOf(season.startsOn);
  const count = Math.floor((dayOf(mondayOf(season.endsOn)) - dayOf(firstMonday)) / DAYS_PER_WEEK) + 1;
  return Array.from({ length: count }, (_, index) => {
    const monday = addDays(firstMonday, index * DAYS_PER_WEEK);
    return {
      number: index + 1,
      monday,
      startsOn: later(monday, season.startsOn),
      endsOn: earlier(addDays(monday, DAYS_PER_WEEK - 1), season.endsOn),
    };
  });
}

/** The week of the season a date is in, or null when the date is outside the season. */
export function weekOfDate(season: SeasonDates, date: string): Week | null {
  if (!inSeason(season, date)) return null;
  return weeksOf(season).find((week) => date >= week.startsOn && date <= week.endsOn) ?? null;
}

/** The week Today and the boards show: null before the season, the last one after it. */
export function currentWeekOf(season: SeasonDates, local: LocalNow): Week | null {
  const state = seasonStateOf(season, local.date);
  if (state === 'before') return null;
  const weeks = weeksOf(season);
  return state === 'ended' ? (weeks.at(-1) ?? null) : weekOfDate(season, local.date);
}

/** Every week begun by now: up to and with the current one. */
export function weeksSoFar(season: SeasonDates, local: LocalNow): Week[] {
  const current = currentWeekOf(season, local);
  return current === null ? [] : weeksOf(season).slice(0, current.number);
}

export function isFinal(week: Week, local: LocalNow): boolean {
  return dayStateOf(week.endsOn, local) === 'closed';
}
