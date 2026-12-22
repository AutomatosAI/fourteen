// "Let coaches see my week" (US-305), the figures without the reading: the last seven days' sessions
// and minutes from the workouts Health gives, and the seven-day means the cards on Me use for hours
// asleep, resting heart rate and steps (src/health-more/since.ts lastWeekMean). Whole numbers in the
// ranges docs/api.md names; a figure the phone does not read is null, and with all four null
// nothing is sent. There is no field a weight, a time or a place could go in. Which coaches get it
// is decided by the coach's name alone (takesWeek). Pure.

import { z } from 'zod';

import type { DayFigure, HealthSource, Workout } from '../health/types';
import { minutesOf } from '../health/qualify';
import { lastWeekMean } from '../health-more/since';
import { MINUTES_FEWEST, MINUTES_MOST } from '../today/check-in';

export const WEEK_DAYS = 7;

const whole = (most: number, fewest = 0) => z.number().int().min(fewest).max(most);

/** What a private turn carries (docs/api.md, A coach and your week), strict and in its ranges. */
export const CoachWeekSchema = z
  .object({
    sessions: z
      .object({ count: whole(50), minutes: whole(5000) })
      .strict()
      .nullable(),
    sleepMinutes: whole(1000).nullable(),
    restingHeartRate: whole(220, 20).nullable(),
    steps: whole(100_000).nullable(),
  })
  .strict()
  .refine((week) => Object.values(week).some((figure) => figure !== null));
export type CoachWeek = z.infer<typeof CoachWeekSchema>;

/** The coaches a week goes to: Auto, Trainer, Physio and Sleep. Never Chef. */
const WEEK_COACHES: ReadonlySet<string> = new Set(['auto', 'trainer', 'physio', 'sleep']);

/** Whether a private turn with this coach may carry the week, by its name alone. */
export function takesWeek(coach: string): boolean {
  return WEEK_COACHES.has(coach);
}

/**
 * Whether the week is offered at all on this phone: from Apple Health only. Nothing read from Health
 * Connect goes to a coach, so on Android there is no switch, no "Sees your week" and no week on a
 * turn, and the server refuses one (403 week_not_taken).
 */
export function weekOffered(source: HealthSource): boolean {
  return source === 'apple';
}

/** What the phone read for the week: each kind's figures, or null when it does not read the kind. */
export type WeekRead = Readonly<{
  workouts: readonly Workout[] | null;
  sleepHours: readonly DayFigure[] | null;
  restingHeart: readonly DayFigure[] | null;
  steps: readonly DayFigure[] | null;
}>;

const inRange = (value: number, fewest: number, most: number) =>
  Number.isFinite(value) && value >= fewest && value <= most ? Math.round(value) : null;

/** The week's sessions: finished workouts of a check-in's length, each counted as a check-in is. */
export function sessionsOf(workouts: readonly Workout[], nowMs: number): CoachWeek['sessions'] {
  const done = workouts.filter(
    (workout) => workout.endedAt.getTime() <= nowMs && minutesOf(workout) >= MINUTES_FEWEST,
  );
  const minutes = done.reduce(
    (sum, workout) => sum + Math.min(minutesOf(workout), MINUTES_MOST),
    0,
  );
  return { count: Math.min(done.length, 50), minutes: Math.min(minutes, 5000) };
}

const meanOf = (figures: readonly DayFigure[] | null, today: string) =>
  figures === null ? null : lastWeekMean(figures, today);

/** The week as it would be sent today; null when the phone reads none of the four. */
export function weekOf(read: WeekRead, today: string, nowMs: number): CoachWeek | null {
  const sleep = meanOf(read.sleepHours, today);
  const heart = meanOf(read.restingHeart, today);
  const steps = meanOf(read.steps, today);
  const week: CoachWeek = {
    sessions: read.workouts === null ? null : sessionsOf(read.workouts, nowMs),
    sleepMinutes: sleep === null ? null : inRange(sleep * 60, 0, 1000),
    restingHeartRate: heart === null ? null : inRange(heart, 20, 220),
    steps: steps === null ? null : inRange(steps, 0, 100_000),
  };
  const parsed = CoachWeekSchema.safeParse(week);
  return parsed.success ? parsed.data : null;
}
