// The one interface both phones' health stores answer through (US-105, US-106): Apple Health on an
// iPhone (native.ts, HealthKit) and Health Connect on Android (native.android.ts), read only. The
// rest of the app sees workouts and weights in these shapes and never a raw sample: a raw sample
// never leaves the phone (PRD FR-7), and a weight in kilos never leaves it at all (US-109: only a
// percent, if the person shares one, src/weight-share/). Tests pass a fake.

import type { CheckInType } from '../today/schemas';

/** Which store the phone has: Apple Health, or Health Connect. */
export type HealthSource = 'apple' | 'health-connect';

/**
 * Whether the store can be read on this device: available; Health Connect not installed, or in need
 * of an update; or no store at all (an Android phone too old for Health Connect). An iPad has Apple
 * Health from iPadOS 17, Fourteen's lowest, and is asked as an iPhone is.
 */
export type HealthAvailability = 'available' | 'not-installed' | 'needs-update' | 'unsupported';

/** A finished or running workout as the store has it, in the app's words. */
export type Workout = Readonly<{
  /** The store's own id for it: what the phone remembers as sent. */
  id: string;
  startedAt: Date;
  endedAt: Date;
  type: CheckInType;
  /**
   * The whole minutes it took with its pauses left out, for one done with Fourteen on an Apple Watch,
   * which says so in what it saves. Any other is counted from its start to its end (qualify.ts).
   */
  minutes?: number;
}>;

/** One weight reading, in kilograms. */
export type WeightReading = Readonly<{ kg: number; at: Date }>;

/** What the app asks to read: workouts always, weight only when the person switched it on. */
export type HealthScope = Readonly<{ weight: boolean }>;

/**
 * What the app reads only to show the person (US-210: src/health-more): steps, a session's
 * distance, hours asleep and resting heart rate. Each is asked for on its own; none is sent.
 */
export type MoreKind = 'steps' | 'distance' | 'sleep' | 'restingHeart';

/** What the app reads, one kind at a time. */
export type HealthKind = 'workouts' | 'weight' | MoreKind;

/** One local day's figure (YYYY-MM-DD on the phone's clock): its steps, or its resting heart rate. */
export type DayFigure = Readonly<{ day: string; value: number }>;

/** A stretch of time asleep, as the store has it. */
export type SleepSpan = Readonly<{ from: Date; to: Date }>;

/**
 * How the system's prompt ended: workouts may be read (on an iPhone, the prompt was shown: HealthKit
 * never says what was allowed); the person did not allow workouts (Health Connect only); or the
 * prompt could not be shown.
 */
export type ReadAsk = 'granted' | 'refused' | 'failed';

export type HealthPort = Readonly<{
  source: HealthSource;
  availability: () => Promise<HealthAvailability>;
  /** Shows the system's prompt for what the scope names; how it ended. */
  requestRead: (scope: HealthScope) => Promise<ReadAsk>;
  /**
   * Whether this kind may be read now: Health Connect's granted permissions; always true on an
   * iPhone (HealthKit never says, and a refusal reads as nothing found).
   */
  canRead: (kind: HealthKind) => Promise<boolean>;
  /** Workouts that started in the range, oldest first. */
  workouts: (from: Date, to: Date) => Promise<readonly Workout[]>;
  /** Weight readings in the range, oldest first. */
  weights: (from: Date, to: Date) => Promise<readonly WeightReading[]>;
  /** Opens the store's own settings, where reading is switched off (Health Connect only). */
  openSettings: () => void;
}> &
  MoreReaders;

/** US-210's reads, one kind at a time, each shown to the person only (src/health-more). */
export type MoreReaders = Readonly<{
  /** Shows the system's prompt for this one kind; how it ended. */
  requestKind: (kind: MoreKind) => Promise<ReadAsk>;
  /** Each of these local days' steps, as the store totals them (one source counted once). */
  stepsByDay: (days: readonly string[]) => Promise<readonly DayFigure[]>;
  /** How far a workout went, in metres; null when the store has no distance for it. */
  sessionDistance: (workout: Workout) => Promise<number | null>;
  /** The stretches asleep that ended in the range, oldest first. */
  sleepSpans: (from: Date, to: Date) => Promise<readonly SleepSpan[]>;
  /** Each local day's resting heart rate in the range (beats a minute), oldest first. */
  restingHeart: (from: Date, to: Date) => Promise<readonly DayFigure[]>;
}>;
