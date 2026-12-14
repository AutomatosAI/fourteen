// The calendar the scoring counts in. Pure: no clock is read here, and no database; the instant and
// the group's time zone come in as arguments. A date is a calendar date as text (`YYYY-MM-DD`), a
// day in the group's zone. A local time is read with Intl (the zone's own rules, summer time
// included), so "noon" is noon on the group's clocks, also on a day its clocks change.
//
// A day is open for a person's answers from its start until noon the next day: today all day, and
// yesterday until 12:00. Before it starts it is to come; after that noon it is closed.

import { dayNumberOf } from '../groups/season.js';

/** Noon, in minutes after midnight: yesterday closes then. */
export const NOON_MINUTES = 12 * 60;
const MINUTES_PER_HOUR = 60;
const MS_PER_DAY = 86_400_000;
const DAYS_PER_WEEK = 7;
/** 1970-01-01 (day 0) was a Thursday: three days after a Monday. */
const THURSDAY_AFTER_MONDAY = 3;
const ISO_DATE_LENGTH = 10;

/** Today's date in the group's zone, and the minutes since its midnight on the group's clocks. */
export type LocalNow = Readonly<{ date: string; minutes: number }>;

export type DayState = 'to_come' | 'open' | 'closed';

/** A date's day number; a date that is not real is a bug in the caller (the routes check first). */
export function dayOf(date: string): number {
  const day = dayNumberOf(date);
  if (day === null) throw new RangeError('Not a calendar date.');
  return day;
}

export function dateOfDay(day: number): string {
  return new Date(day * MS_PER_DAY).toISOString().slice(0, ISO_DATE_LENGTH);
}

export function addDays(date: string, days: number): string {
  return dateOfDay(dayOf(date) + days);
}

/** The Monday of the week (Monday to Sunday) the date is in. */
export function mondayOf(date: string): string {
  const day = dayOf(date);
  const sinceMonday = (((day + THURSDAY_AFTER_MONDAY) % DAYS_PER_WEEK) + DAYS_PER_WEEK) % DAYS_PER_WEEK;
  return dateOfDay(day - sinceMonday);
}

/** Every date from `from` to `to`, both ends; none when `to` comes first. */
export function datesFrom(from: string, to: string): string[] {
  const first = dayOf(from);
  const count = dayOf(to) - first + 1;
  return Array.from({ length: Math.max(0, count) }, (_, index) => dateOfDay(first + index));
}

function partsOf(instant: Date, zone: string): Readonly<Record<string, string>> {
  const format = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  return Object.fromEntries(format.formatToParts(instant).map((part) => [part.type, part.value]));
}

/** The date and the time of day an instant is in the zone. */
export function localNowOf(instant: Date, zone: string): LocalNow {
  const parts = partsOf(instant, zone);
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: Number(parts.hour) * MINUTES_PER_HOUR + Number(parts.minute),
  };
}

/** The date an instant falls on in the zone. */
export function localDateOf(instant: Date, zone: string): string {
  return localNowOf(instant, zone).date;
}

/** Whether a day can still be answered: to come, open (today, or yesterday before noon), closed. */
export function dayStateOf(date: string, local: LocalNow): DayState {
  if (date > local.date) return 'to_come';
  if (date === local.date) return 'open';
  const yesterday = addDays(local.date, -1);
  return date === yesterday && local.minutes < NOON_MINUTES ? 'open' : 'closed';
}
