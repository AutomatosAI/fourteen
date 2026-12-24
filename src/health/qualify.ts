// Which workouts become check-ins (C-13 Check-in found; US-107; docs/api.md POST /v1/check-ins):
// a finished workout of 20 minutes or more that started on a date Today's checkInDays names (the
// dates the server takes a check-in for right now; the workout's date on the phone's clock), that
// the phone has not sent before, on a day whose session is not one from Health already
// (daysWithSessionOf). One a day: the longest of that day's goes, as the server keeps one a day (a
// second is answered 200 with the first, never scored twice). A workout longer than the most a check-in
// takes is sent as that most. A workout done with the watch counts the minutes the watch said it took,
// pauses left out, so the two never disagree about twenty minutes. Pure: every moment handed in.

import { localDateOf } from '../lib/local-day';
import { MINUTES_FEWEST, MINUTES_MOST } from '../today/check-in';
import type { CheckInType } from '../today/schemas';
import type { HealthSource, Workout } from './types';

const MS_PER_MINUTE = 60_000;

export { localDateOf };

/** A check-in the phone sends with source "health". */
export type FoundSession = Readonly<{
  workoutId: string;
  startedAt: string;
  minutes: number;
  type: CheckInType;
}>;

export type QualifyInput = Readonly<{
  workouts: readonly Workout[];
  nowMs: number;
  /** The dates a check-in is taken for right now (Today's checkInDays), oldest first. */
  checkInDays: readonly string[];
  /** Workout ids the phone has sent, or the person said were not workouts. */
  sent: ReadonlySet<string>;
  /** Dates whose session stops the sending (daysWithSessionOf), as YYYY-MM-DD. */
  daysWithSession: ReadonlySet<string>;
}>;

export function minutesOf(workout: Workout): number {
  const whole = workout.endedAt.getTime() - workout.startedAt.getTime();
  return workout.minutes ?? Math.floor(whole / MS_PER_MINUTE);
}

function counts(workout: Workout, input: QualifyInput): boolean {
  const day = localDateOf(workout.startedAt);
  return (
    workout.endedAt.getTime() <= input.nowMs &&
    input.checkInDays.includes(day) &&
    minutesOf(workout) >= MINUTES_FEWEST &&
    !input.sent.has(workout.id) &&
    !input.daysWithSession.has(day)
  );
}

function longestByDay(workouts: readonly Workout[]): readonly Workout[] {
  const byDay = workouts.reduce<ReadonlyMap<string, Workout>>((days, workout) => {
    const day = localDateOf(workout.startedAt);
    const kept = days.get(day);
    if (kept !== undefined && minutesOf(kept) >= minutesOf(workout)) return days;
    return new Map([...days, [day, workout]]);
  }, new Map());
  return [...byDay.values()].sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime());
}

/** The check-ins to send now, oldest first: at most one a day. */
export function sessionsToSend(input: QualifyInput): readonly FoundSession[] {
  return longestByDay(input.workouts.filter((workout) => counts(workout, input))).map(
    (workout) => ({
      workoutId: workout.id,
      startedAt: workout.startedAt.toISOString(),
      minutes: Math.min(MINUTES_MOST, minutesOf(workout)),
      type: workout.type,
    }),
  );
}

type SessionDay = Readonly<{
  date: string;
  session: boolean;
  /** null or left out: an older server, which does not say. */
  source?: 'health' | 'manual' | null;
}>;

/**
 * The dates of Today's week whose session stops one from being sent. From Apple Health, a day typed by
 * hand does not (PRD-009 US-908): the server gives the recorded workout the typed one's place. A day
 * whose session came from Health does, and so does one an older server says nothing of. Health Connect's
 * are as they were: any session on the day stops it.
 */
export function daysWithSessionOf(
  days: readonly SessionDay[],
  store: HealthSource,
): ReadonlySet<string> {
  const givesWay = (day: SessionDay) => store === 'apple' && day.source === 'manual';
  return new Set(days.filter((day) => day.session && !givesWay(day)).map((day) => day.date));
}
