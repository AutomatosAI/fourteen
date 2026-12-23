// User-facing copy for More from Health (US-210): steps, how far a session went, hours asleep and
// resting heart rate, read on this phone and shown only to the person. Plain words, no verdict, no
// medical claim, nothing about calories or the body's shape. The store is named as the phone has
// it ("Apple Health" or "Health Connect").

import type { HealthSource, MoreKind } from '../health/types';
import { deviceWord } from '../layout/device';

export type KindCopy = Readonly<{
  title: string;
  /** The plain explanation shown before the system's prompt for this kind. */
  ask: (store: string) => string;
  allow: string;
  /** Allowed (or, on an iPhone, perhaps not: HealthKit never says) and nothing found. */
  none: (store: string) => string;
}>;

export const KIND_COPY: Readonly<Record<MoreKind, KindCopy>> = Object.freeze({
  steps: {
    title: 'Steps',
    ask: (store) => `See your steps today and this week. Fourteen reads them from ${store}.`,
    allow: 'Show my steps',
    none: (store) => `No steps in ${store} yet.`,
  },
  distance: {
    title: 'How far you went',
    ask: (store) =>
      `See how far a run, walk, ride or swim went. Fourteen reads the distance from ${store}.`,
    allow: 'Show distances',
    none: (store) => `No distance in ${store} for your sessions this week.`,
  },
  sleep: {
    title: 'Sleep',
    ask: (store) => `See how many hours you slept. Fourteen reads them from ${store}.`,
    allow: 'Show my sleep',
    none: (store) => `No sleep in ${store} yet.`,
  },
  restingHeart: {
    title: 'Resting heart rate',
    ask: (store) => `See your resting heart rate. Fourteen reads it from ${store}.`,
    allow: 'Show my resting heart rate',
    none: (store) => `No resting heart rate in ${store} yet.`,
  },
});

export const MORE_COPY = Object.freeze({
  title: (store: string) => `From ${store}`,
  /** On an iPhone the week can go to the coaches; nothing read from Health Connect does. */
  kept: Object.freeze({
    apple: `Read on this ${deviceWord()} and shown only to you. Not sent to your group. Your week’s averages go to the coaches only if you let coaches see your week.`,
    'health-connect': `Read on this ${deviceWord()} and shown only to you. Not sent to your group, and never to a coach.`,
  } satisfies Record<HealthSource, string>),
  refused: (store: string) => `${store} didn’t allow it. You can allow it in ${store}.`,
  promptFailed: (store: string) => `${store} didn’t open. Try again later.`,
  appleHint: 'If you didn’t allow it, change it in the Health app: Sharing, Apps, Fourteen.',
  reading: 'Reading…',
  stepsToday: (steps: string) => `${steps} steps today`,
  stepsWeek: (steps: string) => `${steps} this week`,
  distance: (type: string, day: string, km: string) => `${type}, ${day}: ${km} km`,
  lastNight: (hours: string) => `Last night: ${hours} hours asleep`,
  restingHeart: (beats: string) => `Latest resting heart rate: ${beats}`,
});

/** "Since you stopped": the last week beside the two weeks before the season. No verdict. */
export const SINCE_COPY = Object.freeze({
  /** For a person doing dry days. */
  titleDry: 'Since you stopped',
  /** For a person who is not. */
  titleSeason: 'Since the season began',
  sleep: (now: string, was: string) => `Sleep: ${now} hours a night, was ${was}`,
  restingHeart: (now: string, was: string) => `Resting heart rate: ${now}, was ${was}`,
  foot: (store: string) =>
    `Averages from ${store}: the last 7 days, and the 2 weeks before the season began.`,
  notYet:
    'Your sleep and resting heart rate show here side by side once there are a few days of the season and enough from the two weeks before it.',
});

/** Me's health charts: only the person's, plain words, no verdict and no target. */
export const HEALTH_CHART_COPY = Object.freeze({
  /** The switch over the charts, and what each choice draws. */
  period: 'Your charts: today, this week or this month',
  spans: Object.freeze({
    today: 'Today’s figures.',
    week: 'The last 7 days, to today.',
    month: 'The last 30 days, to today. Distance by week.',
  }),
  stepsSummary: (days: readonly string[]) =>
    `Steps a day, the last ${days.length} days: ${days.join('; ')}.`,
  distanceSummary: (weeks: readonly string[]) =>
    `Kilometres in sessions a week, the last 4 weeks: ${weeks.join('; ')}.`,
  distanceDaysSummary: (days: readonly string[]) =>
    `Kilometres in sessions a day, the last ${days.length} days: ${days.join('; ')}.`,
  sleepSummary: (nights: readonly string[], band: string | null) =>
    `Hours asleep a night, the last ${nights.length} nights: ${nights.join('; ')}.${band === null ? '' : ` ${band}`}`,
  heartSummary: (days: readonly string[], band: string | null) =>
    `Resting heart rate, the last ${days.length} days: ${days.join('; ')}.${band === null ? '' : ` ${band}`}`,
  /** "Thursday 14 January, 6,240". */
  point: (day: string, figure: string) => `${day}, ${figure}`,
  weekOf: (day: string, km: string) => `week of ${day}, ${km} km`,
  noFigure: 'no figure',
  km: (km: string) => `${km} km`,
  steps: (steps: string) => `${steps} steps`,
  hours: (hours: string) => `${hours} hours`,
  beats: (beats: string) => `${beats} beats a minute`,
  /** Said beside the band: the usual range before, never a verdict on now. */
  bandWords: (low: string, high: string) =>
    `The shaded band is your usual range in the 2 weeks before the season: ${low} to ${high}.`,
  bandLegend: 'Before the season',
  pickHint: 'Tap or drag along the chart to see a day.',
  pickHintWeeks: 'Tap or drag along the chart to see a week.',
});
