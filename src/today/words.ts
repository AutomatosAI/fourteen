// Today's words around the server's numbers (C-08): the streak line from its state, the fixed line
// after a slip, the season's period ("this month" for a season that is one calendar month, else
// "this season"), how long ago the phone last heard from the server, and the date line. Every
// number in them is the server's, handed in as it came (R6). Pure.

import {
  clockTime,
  isWholeMonth,
  longDate,
  monthName,
  shortDate,
  weekdayName,
} from '../lib/calendar';
import type { Outcome } from './outbox';
import { DRY_COPY, OUT_OF_DATE_COPY, STREAK_COPY } from './strings';
import type { StreakState } from './schemas';

type SeasonDates = Readonly<{ startsOn: string; endsOn: string }>;

const MS_PER_MINUTE = 60_000;
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;

/** The bold part of "Dry streak: …", from the server's streak (docs/api.md streak.state). */
export function streakWords(streak: Readonly<{ days: number; state: StreakState }>): string {
  switch (streak.state) {
    case 'running':
      return STREAK_COPY.running(streak.days);
    case 'waiting':
      return STREAK_COPY.waiting;
    case 'restarts':
      return STREAK_COPY.restarts;
    default:
      return STREAK_COPY.starts;
  }
}

/** "this month" for a season that is one whole calendar month, else "this season". */
export function seasonPeriod(season: SeasonDates): string {
  return isWholeMonth(season) ? DRY_COPY.thisMonth : DRY_COPY.thisSeason;
}

/**
 * The fixed words after a slip (6.3): "Noted. Back on it tomorrow. Your 12 dry days this month
 * still stand." with the server's season dry days. With none yet, nothing stands to be named.
 */
export function slipLine(seasonDays: number, season: SeasonDates): string {
  if (seasonDays === 0) return DRY_COPY.slipBack;
  return `${DRY_COPY.slipBack} ${DRY_COPY.slipStands(seasonDays, seasonPeriod(season))}`;
}

/** The after-a-slip card's title: "Thursday: you had a drink", or "Today: …". */
export function slipTitle(date: string, day: 'today' | 'yesterday'): string {
  return DRY_COPY.slipTitle(day === 'today' ? DRY_COPY.today : weekdayName(date));
}

/** "Dry days in January" for a one-month season, else "Dry days this season". */
export function seasonDaysTitle(season: SeasonDates): string {
  return isWholeMonth(season)
    ? DRY_COPY.seasonDaysIn(monthName(season.startsOn))
    : DRY_COPY.seasonDaysThisSeason;
}

/** "just now", "5 minutes ago", "2 hours ago", "3 days ago": since the phone last heard. */
export function agoWords(updatedAt: number, now: number): string {
  const minutes = Math.floor(Math.max(0, now - updatedAt) / MS_PER_MINUTE);
  if (minutes < 1) return OUT_OF_DATE_COPY.justNow;
  if (minutes < MINUTES_PER_HOUR) return OUT_OF_DATE_COPY.minutesAgo(minutes);
  const hours = Math.floor(minutes / MINUTES_PER_HOUR);
  if (hours < HOURS_PER_DAY) return OUT_OF_DATE_COPY.hoursAgo(hours);
  return OUT_OF_DATE_COPY.daysAgo(Math.floor(hours / HOURS_PER_DAY));
}

/** "Last updated 2 hours ago". */
export function lastUpdatedLine(updatedAt: number, now: number): string {
  return OUT_OF_DATE_COPY.lastUpdated(agoWords(updatedAt, now));
}

/** Today's header line: the server's date and the phone's time, "Sun 17 Jan · 18:40". */
export function dateLine(date: string, now: Date): string {
  return `${shortDate(date)} · ${clockTime(now)}`;
}

/** "21:34" for an answer's time, on the phone's clock; null when the server gave none. */
export function answeredTime(answeredAt: string | null): string | null {
  if (answeredAt === null) return null;
  const moment = new Date(answeredAt);
  return Number.isNaN(moment.getTime()) ? null : clockTime(moment);
}

/** The words for waiting answers the server would not take; none for those sent or kept. */
export function outcomeWords(outcomes: readonly Outcome[]): readonly string[] {
  return outcomes.flatMap((outcome) => {
    if (outcome.result === 'closed') return [DRY_COPY.closed(longDate(outcome.date))];
    if (outcome.result === 'refused') return [DRY_COPY.refused(longDate(outcome.date))];
    return [];
  });
}
