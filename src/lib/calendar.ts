// Calendar dates as the server writes them (YYYY-MM-DD, in the group's time zone), read as written:
// never through the phone's clock or its time zone. Which weekday a date is, the Monday of its
// week, the days of its month, whether a season is one whole calendar month, and the words for
// them. The one exception, clockTime, reads a moment on the phone's own clock. Pure.

import { CALENDAR_COPY } from './strings';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const DAYS_A_WEEK = 7;
/** getUTCDay's Sunday (0), moved to the end of a Monday-first week. */
const SUNDAY_SHIFT = 6;
const SHORT = 3;
const PAD = 2;

export type CalendarDay = Readonly<{ year: number; month: number; day: number }>;

export function partsOf(date: string): CalendarDay {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  return { year, month, day };
}

function utcOf(date: string): number {
  const { year, month, day } = partsOf(date);
  return Date.UTC(year, month - 1, day);
}

function dateOfUtc(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** The date `count` days after (or before, when negative) this one. */
export function addDays(date: string, count: number): string {
  return dateOfUtc(utcOf(date) + count * MS_PER_DAY);
}

/** 0 for Monday to 6 for Sunday. */
export function weekdayOf(date: string): number {
  return (new Date(utcOf(date)).getUTCDay() + SUNDAY_SHIFT) % DAYS_A_WEEK;
}

/** The Monday of the week the date is in. */
export function mondayOf(date: string): string {
  return addDays(date, -weekdayOf(date));
}

/** The seven dates of the week the date is in, Monday first. */
export function weekOf(date: string): readonly string[] {
  const monday = mondayOf(date);
  return Array.from({ length: DAYS_A_WEEK }, (_, index) => addDays(monday, index));
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

const pad = (value: number) => String(value).padStart(PAD, '0');

/** The first and last date of the month the date is in. */
export function monthRange(date: string): Readonly<{ from: string; to: string }> {
  const { year, month } = partsOf(date);
  const prefix = `${year}-${pad(month)}`;
  return { from: `${prefix}-01`, to: `${prefix}-${pad(daysInMonth(year, month))}` };
}

/** Every date of the month the date is in, in order. */
export function datesOfMonth(date: string): readonly string[] {
  const { from, to } = monthRange(date);
  const count = partsOf(to).day;
  return Array.from({ length: count }, (_, index) => addDays(from, index));
}

/** True for a season that is one whole calendar month: 1 to 31 January. */
export function isWholeMonth(season: Readonly<{ startsOn: string; endsOn: string }>): boolean {
  const range = monthRange(season.startsOn);
  return season.startsOn === range.from && season.endsOn === range.to;
}

export function monthName(date: string): string {
  return CALENDAR_COPY.months[partsOf(date).month - 1] ?? '';
}

export function weekdayName(date: string): string {
  return CALENDAR_COPY.weekdays[weekdayOf(date)] ?? '';
}

/** "17 January". */
export function dayAndMonth(date: string): string {
  return `${partsOf(date).day} ${monthName(date)}`;
}

/** "Sunday 31 January". */
export function longDate(date: string): string {
  return `${weekdayName(date)} ${dayAndMonth(date)}`;
}

/** "Sun 17 Jan", as Today's header has it. */
export function shortDate(date: string): string {
  const short = (word: string) => word.slice(0, SHORT);
  return `${short(weekdayName(date))} ${partsOf(date).day} ${short(monthName(date))}`;
}

/** "January 2027". */
export function monthAndYear(date: string): string {
  return `${monthName(date)} ${partsOf(date).year}`;
}

/** "21:34": a moment on the phone's clock, in its own time zone. */
export function clockTime(moment: Date): string {
  return `${pad(moment.getHours())}:${pad(moment.getMinutes())}`;
}
