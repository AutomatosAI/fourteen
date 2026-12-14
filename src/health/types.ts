// The one interface both phones' health stores answer through (US-105, US-106): Apple Health on an
// iPhone (native.ts, HealthKit) and Health Connect on Android (native.android.ts), read only. The
// rest of the app sees workouts and weights in these shapes and never a raw sample: a raw sample
// never leaves the phone (PRD FR-7), and a weight never leaves it at all (US-109). Tests pass a fake.

import type { CheckInType } from '../today/schemas';

/** Which store the phone has: Apple Health, or Health Connect. */
export type HealthSource = 'apple' | 'health-connect';

/**
 * Whether the store can be read on this phone: available; Health Connect not installed, or in need
 * of an update; or no store at all (an iPad, an Android phone too old for Health Connect).
 */
export type HealthAvailability = 'available' | 'not-installed' | 'needs-update' | 'unsupported';

/** A finished or running workout as the store has it, in the app's words. */
export type Workout = Readonly<{
  /** The store's own id for it: what the phone remembers as sent. */
  id: string;
  startedAt: Date;
  endedAt: Date;
  type: CheckInType;
}>;

/** One weight reading, in kilograms. */
export type WeightReading = Readonly<{ kg: number; at: Date }>;

/** What the app asks to read: workouts always, weight only when the person switched it on. */
export type HealthScope = Readonly<{ weight: boolean }>;

/** What the app reads, one kind at a time. */
export type HealthKind = 'workouts' | 'weight';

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
}>;
