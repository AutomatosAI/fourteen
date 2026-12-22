// Apple Health on an iPhone (US-105), through @kingstinct/react-native-healthkit: read only. It asks
// to read workouts, and body mass only when the person switched weight on; it never asks to write: the
// one thing written, a workout done with the watch, is the watch app's own to ask for (targets/watch). HealthKit never
// says whether reading was allowed: a refusal reads as no workouts. Its Android twin is
// native.android.ts; both answer as HealthPort (types.ts), and __tests__/ports.test.ts holds both to
// it over a fake of each library. Records become the app's shapes in records.ts.

import {
  isHealthDataAvailableAsync,
  queryQuantitySamples,
  queryWorkoutSamples,
  requestAuthorization,
} from '@kingstinct/react-native-healthkit';

import { appleMore } from '../health-more/apple';
import { logger } from '../lib/logger';
import { weightFromApple, workoutFromApple } from './records';
import type { HealthPort, HealthScope, ReadAsk, WeightReading, Workout } from './types';

const WORKOUTS = 'HKWorkoutTypeIdentifier';
const BODY_MASS = 'HKQuantityTypeIdentifierBodyMass';
/** Every sample in the range: two open days of workouts, or a season of weights. */
const ALL = 0;

const classOf = (error: unknown) => (error instanceof Error ? error.name : typeof error);

/** Shown is as much as HealthKit says: 'granted' means the prompt was shown, never what was allowed. */
async function requestRead(scope: HealthScope): Promise<ReadAsk> {
  try {
    const shown = await requestAuthorization({
      toRead: scope.weight ? [WORKOUTS, BODY_MASS] : [WORKOUTS],
    });
    return shown ? 'granted' : 'failed';
  } catch (error) {
    logger.warn('[health] Apple Health did not show its prompt', classOf(error));
    return 'failed';
  }
}

async function workouts(from: Date, to: Date): Promise<readonly Workout[]> {
  const found = await queryWorkoutSamples({
    limit: ALL,
    ascending: true,
    filter: { date: { startDate: from, endDate: to } },
  });
  return found.map(workoutFromApple).filter((each) => each !== null);
}

async function weights(from: Date, to: Date): Promise<readonly WeightReading[]> {
  const found = await queryQuantitySamples(BODY_MASS, {
    limit: ALL,
    ascending: true,
    unit: 'kg',
    filter: { date: { startDate: from, endDate: to } },
  });
  return found.map(weightFromApple).filter((each) => each !== null);
}

export const healthPort: HealthPort = Object.freeze({
  source: 'apple',
  availability: async () => ((await isHealthDataAvailableAsync()) ? 'available' : 'unsupported'),
  requestRead,
  // HealthKit never says whether reading was allowed: a refusal reads as nothing found
  canRead: async () => true,
  workouts,
  weights,
  // Apple Health has no page an app may open; the Health app holds the switch (the words say so)
  openSettings: () => undefined,
  // US-210: steps, a session's distance, sleep and resting heart rate, shown to the person only
  ...appleMore,
});
