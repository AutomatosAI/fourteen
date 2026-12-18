// Which week the week plan is about (PRD-004 US-401): Today's card offers next week from Sunday at
// 08:00, and the rest of this one on any other day. The day is the group's (Today's `date`) while
// that read is from today, else the phone's; the hour is read on the phone's clock, as "Training
// tomorrow?" reads noon (src/plans/ask.ts). Pure.

import { addDays, mondayOf, weekdayOf, weekOf } from '../lib/calendar';
import { localDateOf } from '../lib/local-day';
import type { Today } from '../today/schemas';

export const NEXT_WEEK_FROM_HOUR = 8;
const SUNDAY = 6;
const DAYS_A_WEEK = 7;

/** The Monday of the week Today's card is about. */
export function offeredWeek(today: string, nowMs: number): string {
  const monday = mondayOf(today);
  const next = weekdayOf(today) === SUNDAY && new Date(nowMs).getHours() >= NEXT_WEEK_FROM_HOUR;
  return next ? addDays(monday, DAYS_A_WEEK) : monday;
}

/** Today on the group's clock: the server's date while it is today's read, else the phone's. */
export function todayFor(serverDate: string | null, nowMs: number): string {
  return serverDate ?? localDateOf(new Date(nowMs));
}

/** The week's days from today on: the ones a session can go on. */
export function daysAhead(week: string, today: string): readonly string[] {
  return weekOf(week).filter((date) => date >= today);
}

/** The dates of this week the person has trained on, as Today has them; [] with none read. */
export function trainedDates(today: Pick<Today, 'week'> | null): readonly string[] {
  return (today?.week?.days ?? []).filter((day) => day.session).map((day) => day.date);
}

/** The week on screen: the one picked while it is this week's or the next one's, else the one offered. */
export function weekOnScreen(picked: string | null, today: string, nowMs: number): string {
  const monday = mondayOf(today);
  const open = picked === monday || picked === addDays(monday, DAYS_A_WEEK);
  return picked !== null && open ? picked : offeredWeek(today, nowMs);
}
