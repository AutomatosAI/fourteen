// US-210's reads from Apple Health (src/health/native.ts spreads them into the one HealthPort):
// steps, a session's distance, sleep and resting heart rate, each asked for on its own and read
// only. HealthKit never says whether reading was allowed: a refusal reads as nothing found, which
// the cards show as a calm empty state. Records become the app's shapes in records.ts. Nothing is
// logged but a failure's class.

import {
  type ObjectTypeIdentifier,
  queryCategorySamples,
  queryQuantitySamples,
  queryStatisticsCollectionForQuantity,
  queryWorkoutSamples,
  requestAuthorization,
} from '@kingstinct/react-native-healthkit';

import { logger } from '../lib/logger';
import { localMidnightAfter, localMidnightOf } from '../lib/local-day';
import type { MoreKind, MoreReaders, ReadAsk, Workout } from '../health/types';
import { asleepFromApple, meanByDay, metresOf, stepsFromApple } from './records';

const STEPS = 'HKQuantityTypeIdentifierStepCount';
const RESTING_HEART = 'HKQuantityTypeIdentifierRestingHeartRate';
const SLEEP = 'HKCategoryTypeIdentifierSleepAnalysis';
const WORKOUTS = 'HKWorkoutTypeIdentifier';
/** A session's distance is the workout's own total: on foot, on a bike, or in the water. */
const DISTANCES = [
  'HKQuantityTypeIdentifierDistanceWalkingRunning',
  'HKQuantityTypeIdentifierDistanceCycling',
  'HKQuantityTypeIdentifierDistanceSwimming',
] as const;

const TYPES: Readonly<Record<MoreKind, readonly ObjectTypeIdentifier[]>> = Object.freeze({
  steps: [STEPS],
  distance: [WORKOUTS, ...DISTANCES],
  sleep: [SLEEP],
  restingHeart: [RESTING_HEART],
});

/** Every sample in the range. */
const ALL = 0;

const classOf = (error: unknown) => (error instanceof Error ? error.name : typeof error);

async function requestKind(kind: MoreKind): Promise<ReadAsk> {
  try {
    const shown = await requestAuthorization({ toRead: TYPES[kind] });
    return shown ? 'granted' : 'failed';
  } catch (error) {
    logger.warn('[health] Apple Health did not show its prompt', classOf(error));
    return 'failed';
  }
}

async function stepsByDay(days: readonly string[]) {
  const first = days[0];
  const last = days.at(-1);
  if (first === undefined || last === undefined) return [];
  const startDate = new Date(localMidnightOf(first));
  const found = await queryStatisticsCollectionForQuantity(
    STEPS,
    ['cumulativeSum'],
    startDate,
    { day: 1 },
    { filter: { date: { startDate, endDate: new Date(localMidnightAfter(last)) } }, unit: 'count' },
  );
  return stepsFromApple(found, days);
}

async function sessionDistance(workout: Workout): Promise<number | null> {
  const found = await queryWorkoutSamples({
    limit: ALL,
    ascending: true,
    filter: { date: { startDate: workout.startedAt, endDate: workout.endedAt } },
  });
  const total = found.find((each) => each.uuid === workout.id)?.totalDistance;
  return total === undefined ? null : metresOf(total.quantity, total.unit);
}

async function sleepSpans(from: Date, to: Date) {
  const found = await queryCategorySamples(SLEEP, {
    limit: ALL,
    ascending: true,
    filter: { date: { startDate: from, endDate: to } },
  });
  return asleepFromApple(
    found.map((each) => ({
      startDate: each.startDate,
      endDate: each.endDate,
      value: Number(each.value),
    })),
  );
}

async function restingHeart(from: Date, to: Date) {
  const found = await queryQuantitySamples(RESTING_HEART, {
    limit: ALL,
    ascending: true,
    unit: 'count/min',
    filter: { date: { startDate: from, endDate: to } },
  });
  return meanByDay(found.map((each) => ({ at: new Date(each.startDate), value: each.quantity })));
}

export const appleMore: MoreReaders = Object.freeze({
  requestKind,
  stepsByDay,
  sessionDistance,
  sleepSpans,
  restingHeart,
});
