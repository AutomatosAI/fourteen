// The weeks the weekly counts are kept by (docs/api.md, "The weekly counts"). Pure: the instant and
// the group's zone come in as arguments. A week is its Monday on the group's own clock; it is final
// from noon on the Monday after it, as the scoring's is (scoring/weeks.ts isFinal).

import { addDays, dayOf, localDateOf, localNowOf, mondayOf, NOON_MINUTES } from '../scoring/calendar.js';

const DAYS_PER_WEEK = 7;

export const SIZE_BANDS = ['1', '2-4', '5-9', '10-20'] as const;
export type SizeBand = (typeof SIZE_BANDS)[number];

/** The band of a group with this many members. */
export function sizeBandOf(size: number): SizeBand {
  if (size <= 1) return '1';
  if (size <= 4) return '2-4';
  return size <= 9 ? '5-9' : '10-20';
}

/** The group's cohort: the Monday of the week it was started, on its own clock. */
export function cohortOf(startedAt: Date, zone: string): string {
  return mondayOf(localDateOf(startedAt, zone));
}

/** The Monday of the last week that is final at `now`: last week's, or before Monday's noon the one before. */
export function lastFinalWeek(now: Date, zone: string): string {
  const local = localNowOf(now, zone);
  const monday = mondayOf(local.date);
  const still = local.date === monday && local.minutes < NOON_MINUTES;
  return addDays(monday, still ? -2 * DAYS_PER_WEEK : -DAYS_PER_WEEK);
}

/** The number of a week since the group was started: its first is 1. */
export function weekNumberOf(week: string, cohort: string): number {
  return (dayOf(week) - dayOf(cohort)) / DAYS_PER_WEEK + 1;
}

/** The weeks still to be counted, oldest first: from the one after `countedTo` (from the cohort's own
 * with none counted) to the last that is final. */
export function weeksDue(cohort: string, countedTo: string | null, last: string): string[] {
  const first = countedTo === null ? cohort : addDays(countedTo, DAYS_PER_WEEK);
  const count = (dayOf(last) - dayOf(first)) / DAYS_PER_WEEK + 1;
  return Array.from({ length: Math.max(0, count) }, (_, index) => addDays(first, index * DAYS_PER_WEEK));
}
