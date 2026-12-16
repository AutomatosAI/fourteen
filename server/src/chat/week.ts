// A coach and your week (PRD-003 US-305; docs/api.md, "A coach and your week"): the last seven days
// from the phone's Health, sent with a private turn to Auto, Trainer, Physio or Sleep while the
// person has "Let coaches see my week" on. Never to Chef, never with the pint button, a draft or a
// group post.
//
// The phone sends numbers only, in a strict shape with ranges: there is no field a weight, a time or
// a place could go in, and nothing typed. The server writes one sentence from them in fixed words
// (as chat/words.ts does) and gives it to Automatos as the turn's app context: for that reply only,
// kept nowhere by the server. No figure is ever logged, kept in a table or put in an error.

import { z } from 'zod';

import type { Coach } from './coaches.js';
import { namesInWords } from './words.js';

const MINUTES_AN_HOUR = 60;

const whole = (min: number, max: number) => z.number().int().min(min).max(max);

/** The week as the phone sends it: each of the four always there, null when the phone does not read
 * it; all four null is no week. */
export const weekSchema = z
  .strictObject({
    sessions: z.strictObject({ count: whole(0, 50), minutes: whole(0, 5000) }).nullable(),
    sleepMinutes: whole(0, 1000).nullable(),
    restingHeartRate: whole(20, 220).nullable(),
    steps: whole(0, 100_000).nullable(),
  })
  .refine((week) => Object.values(week).some((value) => value !== null));

export type Week = z.infer<typeof weekSchema>;

/** The coaches a week may go to. */
export const WEEK_COACHES: ReadonlySet<Coach> = new Set<Coach>(['auto', 'trainer', 'physio', 'sleep']);

const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

/** 400 minutes as "6 hours and 40 minutes"; whole hours as "7 hours". */
export function durationWords(minutes: number): string {
  const hours = Math.floor(minutes / MINUTES_AN_HOUR);
  const rest = minutes % MINUTES_AN_HOUR;
  if (rest === 0) return plural(hours, 'hour', 'hours');
  if (hours === 0) return plural(rest, 'minute', 'minutes');
  return `${plural(hours, 'hour', 'hours')} and ${plural(rest, 'minute', 'minutes')}`;
}

export const WEEK_WORDS = {
  opening: "For this reply only, the person's phone says that over the last seven days",
  sessions: (count: number, minutes: number): string =>
    `they trained ${plural(count, 'time', 'times')} for ${plural(minutes, 'minute', 'minutes')} in all`,
  sleep: (minutes: number): string => `they slept ${durationWords(minutes)} a night on average`,
  restingHeartRate: (beats: number): string => `their resting heart rate was ${beats} beats a minute on average`,
  steps: (steps: number): string => `they walked ${plural(steps, 'step', 'steps')} a day on average`,
} as const;

/** The week in one sentence of fixed words: only the figures the phone sent, in a fixed order. */
export function weekSentenceOf(week: Week): string {
  const parts = [
    week.sessions === null ? null : WEEK_WORDS.sessions(week.sessions.count, week.sessions.minutes),
    week.sleepMinutes === null ? null : WEEK_WORDS.sleep(week.sleepMinutes),
    week.restingHeartRate === null ? null : WEEK_WORDS.restingHeartRate(week.restingHeartRate),
    week.steps === null ? null : WEEK_WORDS.steps(week.steps),
  ].filter((part): part is string => part !== null);
  return `${WEEK_WORDS.opening} ${namesInWords(parts)}.`;
}
