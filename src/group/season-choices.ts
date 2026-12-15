// The choices for a season's dates (PRD-002 US-201): when it starts and how long it runs, with no
// date picker. Start a group (step 2), the next season and "Change the dates" in Group settings all
// use them; the warm-up's dates are worked out here too. Pure: dates are read as written
// (YYYY-MM-DD), never through the phone's clock; "today" is passed in (the group's date from
// GET /v1/today where the phone has it).
//
// Starts, from the first day free (today, or the day after the running season ends):
// - that day ("Today" when it is today);
// - the Monday after it ("Next Monday" when it is today);
// - the coming 1 January, while it is ahead and no more than 92 days away (so from 1 October: a
//   warm-up of at most 92 days can fill the gap), and not already one of the two above.
// Lengths: 2 weeks, 4 weeks, the month (only for a start on the 1st: to the month's last day) and
// 8 weeks. It opens on the first start and 4 weeks.

import { addDays, monthRange, partsOf, weekdayOf } from '../lib/calendar';
import type { SeasonDates } from './season';

export const START_KINDS = ['first', 'monday', 'newYear'] as const;
export type StartKind = (typeof START_KINDS)[number];
export const LENGTHS = ['twoWeeks', 'fourWeeks', 'month', 'eightWeeks'] as const;
export type Length = (typeof LENGTHS)[number];

export type StartChoice = Readonly<{ kind: StartKind; date: string }>;
export type SeasonPick = Readonly<{ start: StartKind; length: Length }>;

export const FIRST_PICK: SeasonPick = Object.freeze({ start: 'first', length: 'fourWeeks' });

const DAYS_A_WEEK = 7;
const WEEKS: Readonly<Record<Exclude<Length, 'month'>, number>> = Object.freeze({
  twoWeeks: 2,
  fourWeeks: 4,
  eightWeeks: 8,
});
/** The longest season, both ends counted (docs/api.md). */
export const SEASON_MOST_DAYS = 92;
/** A season is at least two days. */
const SEASON_LEAST_DAYS = 2;

/** Days from one date to another: 1 for tomorrow. */
export function daysBetween(from: string, to: string): number {
  const utc = (date: string) => {
    const { year, month, day } = partsOf(date);
    return Date.UTC(year, month - 1, day);
  };
  return Math.round((utc(to) - utc(from)) / (24 * 60 * 60 * 1000));
}

/** The Monday after the date (a week on, when it is a Monday). */
export function mondayAfter(date: string): string {
  return addDays(date, DAYS_A_WEEK - weekdayOf(date));
}

/** The first 1 January on or after the date. */
export function newYearFrom(date: string): string {
  const { year, month, day } = partsOf(date);
  return month === 1 && day === 1 ? date : `${year + 1}-01-01`;
}

/** The starts offered from the first day free, on the group's `today`. */
export function startChoices(today: string, firstFree: string): readonly StartChoice[] {
  const first: StartChoice = { kind: 'first', date: firstFree };
  const monday: StartChoice = { kind: 'monday', date: mondayAfter(firstFree) };
  const newYear = newYearFrom(firstFree);
  const offerNewYear =
    newYear !== first.date &&
    newYear !== monday.date &&
    daysBetween(today, newYear) <= SEASON_MOST_DAYS;
  return offerNewYear ? [first, monday, { kind: 'newYear', date: newYear }] : [first, monday];
}

/** The lengths offered for a start: the month only for a start on the 1st. */
export function lengthChoices(startsOn: string): readonly Length[] {
  return partsOf(startsOn).day === 1 ? LENGTHS : LENGTHS.filter((length) => length !== 'month');
}

/** The dates a start and a length make. */
export function datesOf(startsOn: string, length: Length): SeasonDates {
  const endsOn =
    length === 'month'
      ? monthRange(startsOn).to
      : addDays(startsOn, WEEKS[length] * DAYS_A_WEEK - 1);
  return { startsOn, endsOn };
}

/** The pick made good for the choices on offer: a start or a length no longer offered goes back
 * to the first start and 4 weeks. */
export function pickWithin(pick: SeasonPick, starts: readonly StartChoice[]): SeasonPick {
  const start = starts.find((choice) => choice.kind === pick.start) ?? starts[0];
  if (start === undefined) return FIRST_PICK;
  const length = lengthChoices(start.date).includes(pick.length) ? pick.length : FIRST_PICK.length;
  return { start: start.kind, length };
}

/** The dates of a pick among the starts on offer; null when there is no start. */
export function pickedDates(pick: SeasonPick, starts: readonly StartChoice[]): SeasonDates | null {
  const made = pickWithin(pick, starts);
  const start = starts.find((choice) => choice.kind === made.start);
  return start === undefined ? null : datesOf(start.date, made.length);
}

/**
 * The warm-up while the group's only season is still to come: today to the day before it starts,
 * at most 92 days; null when fewer than two days are left before it.
 */
export function warmUpFor(today: string, coming: SeasonDates): SeasonDates | null {
  if (daysBetween(today, coming.startsOn) < SEASON_LEAST_DAYS) return null;
  const dayBefore = addDays(coming.startsOn, -1);
  const longest = addDays(today, SEASON_MOST_DAYS - 1);
  return { startsOn: today, endsOn: dayBefore < longest ? dayBefore : longest };
}
