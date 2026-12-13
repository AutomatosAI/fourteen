// Which workouts become check-ins (C-13 Check-in found; US-107; docs/api.md POST /v1/check-ins):
// a finished workout of 20 minutes or more that started on a day still open (today on the phone, or
// yesterday while it still takes answers, until noon), that the phone has not sent before, on a
// day the server does not already count a session for. One a day: the longest of that day's goes,
// as the server keeps one a day (a second is answered 200 with the first, never scored twice). A
// workout longer than the most a check-in takes is sent as that most. Pure: every moment handed in.

import { boundsOf, MINUTES_FEWEST, MINUTES_MOST } from '../today/check-in';
import type { CheckInType } from '../today/schemas';
import type { Workout } from './types';

const MS_PER_MINUTE = 60_000;
const PAD = 2;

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
  /** Yesterday still takes answers (Today's dry.yesterday.open). */
  yesterdayOpen: boolean;
  /** Workout ids the phone has sent, or the person said were not workouts. */
  sent: ReadonlySet<string>;
  /** Dates the server already counts a session for (Today's week), as YYYY-MM-DD. */
  daysWithSession: ReadonlySet<string>;
}>;

export function minutesOf(workout: Workout): number {
  return Math.floor((workout.endedAt.getTime() - workout.startedAt.getTime()) / MS_PER_MINUTE);
}

/** The phone's local date of a moment, YYYY-MM-DD. */
export function localDateOf(moment: Date): string {
  const pad = (value: number) => String(value).padStart(PAD, '0');
  return `${moment.getFullYear()}-${pad(moment.getMonth() + 1)}-${pad(moment.getDate())}`;
}

function counts(workout: Workout, input: QualifyInput): boolean {
  const { earliestMs } = boundsOf(input.nowMs, input.yesterdayOpen);
  return (
    workout.endedAt.getTime() <= input.nowMs &&
    workout.startedAt.getTime() >= earliestMs &&
    minutesOf(workout) >= MINUTES_FEWEST &&
    !input.sent.has(workout.id) &&
    !input.daysWithSession.has(localDateOf(workout.startedAt))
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

/** The dates Today's week shows a session on. */
export function daysWithSessionOf(
  days: readonly Readonly<{ date: string; session: boolean }>[],
): ReadonlySet<string> {
  return new Set(days.filter((day) => day.session).map((day) => day.date));
}
