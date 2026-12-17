// The weeks a person can plan dinners for, and their nights (docs/api.md, Chef's dinners): this
// week's and the next one's, each named by its Monday. The server reads the week on the clock of
// the group the person joined first, or on UTC for a person in no group; the phone reads its own
// for a person in a group (the group's clock is theirs, near enough: a week it does not take is
// refused in words, refusals.ts), and UTC for one in none. The server picks the nights, the first
// still to come; the phone only counts how many are left, to say so before asking. Pure.

import { addDays, mondayOf, weekdayName, weekdayOf } from '../lib/calendar';
import { localDateOf } from '../lib/local-day';
import { NIGHTS, NightSchema, type Night } from './content';

const DAYS_A_WEEK = 7;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SHORT_DAY = 3;

/** Today on the clock the weeks are read on. */
export function dinnersToday(now: Date, inGroup: boolean): string {
  return inGroup ? localDateOf(now) : now.toISOString().slice(0, 10);
}

export type Weeks = Readonly<{ current: string; next: string }>;

/** The Mondays of this week and the next. */
export function weeksFrom(today: string): Weeks {
  const current = mondayOf(today);
  return { current, next: addDays(current, DAYS_A_WEEK) };
}

/** True for a real date that is a Monday. */
export function isMonday(value: string): boolean {
  if (!DATE.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00.000Z`);
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== value) return false;
  return mondayOf(value) === value;
}

/** The nights of the week still to come, tonight among them: 7 for the next week. */
export function nightsLeft(week: string, today: string): number {
  if (week > today) return DAYS_A_WEEK;
  return mondayOf(today) === week ? DAYS_A_WEEK - weekdayOf(today) : 0;
}

export function dateOfNight(week: string, night: Night): string {
  return addDays(week, NIGHTS.indexOf(night));
}

/** "Tuesday". */
export function nightName(week: string, night: Night): string {
  return weekdayName(dateOfNight(week, night));
}

/** "Tue". */
export function shortNightName(week: string, night: Night): string {
  return nightName(week, night).slice(0, SHORT_DAY);
}

/** The night that is today, or null when today is not in the week. */
export function tonightIn(week: string, today: string): Night | null {
  return mondayOf(today) === week ? (NIGHTS[weekdayOf(today)] ?? null) : null;
}

type Params = Readonly<Record<string, string | string[] | undefined>>;

/** The week a route names, or null for anything but a Monday. */
export function weekParam(params: Params): string | null {
  const week = params['week'];
  return typeof week === 'string' && isMonday(week) ? week : null;
}

/** The night a route names, or null. */
export function nightParam(params: Params): Night | null {
  const read = NightSchema.safeParse(params['day']);
  return read.success ? read.data : null;
}

/** True when the route asks for the draft's dinner, not the one kept. */
export function draftParam(params: Params): boolean {
  return params['of'] === 'draft';
}
