// US-210's reads from Health Connect (src/health/native.android.ts spreads them into the one
// HealthPort), the twin of apple.ts: steps, a session's distance, sleep and resting heart rate,
// each asked for on its own (READ_STEPS, READ_DISTANCE, READ_SLEEP, READ_RESTING_HEART_RATE in
// app.json), read only. Steps and distance are Health Connect's own totals (aggregateRecord), so a
// phone and a watch counting the same walk count it once. Nothing is logged but a failure's class.

import { aggregateRecord, readRecords, requestPermission } from 'react-native-health-connect';

import { logger } from '../lib/logger';
import { localMidnightAfter, localMidnightOf } from '../lib/local-day';
import type { MoreKind, MoreReaders, ReadAsk, Workout } from '../health/types';
import { asleepFromAndroid, meanByDay } from './records';

/** Each kind's record type in Health Connect. */
export const MORE_RECORD_TYPE = Object.freeze({
  steps: 'Steps',
  distance: 'Distance',
  sleep: 'SleepSession',
  restingHeart: 'RestingHeartRate',
} as const satisfies Record<MoreKind, string>);

type Granted = readonly Readonly<{ accessType: string; recordType?: unknown }>[];

const classOf = (error: unknown) => (error instanceof Error ? error.name : typeof error);

function between(from: Date, to: Date) {
  return {
    timeRangeFilter: {
      operator: 'between',
      startTime: from.toISOString(),
      endTime: to.toISOString(),
    },
  } as const;
}

async function requestKind(initialised: () => Promise<boolean>, kind: MoreKind): Promise<ReadAsk> {
  if (!(await initialised())) return 'failed';
  try {
    const recordType = MORE_RECORD_TYPE[kind];
    const granted: Granted = await requestPermission([{ accessType: 'read', recordType }]);
    const holds = granted.some(
      (each) => each.accessType === 'read' && each.recordType === recordType,
    );
    return holds ? 'granted' : 'refused';
  } catch (error) {
    logger.warn('[health] Health Connect did not show its prompt', classOf(error));
    return 'failed';
  }
}

async function stepsOn(day: string) {
  const range = between(new Date(localMidnightOf(day)), new Date(localMidnightAfter(day)));
  const total = await aggregateRecord({ recordType: 'Steps', ...range });
  return Number.isFinite(total.COUNT_TOTAL) ? [{ day, value: Math.round(total.COUNT_TOTAL) }] : [];
}

/** The readers, over Health Connect initialised once a launch (native.android.ts). */
export function androidMore(initialised: () => Promise<boolean>): MoreReaders {
  async function stepsByDay(days: readonly string[]) {
    if (!(await initialised())) return [];
    return (await Promise.all(days.map(stepsOn))).flat();
  }

  async function sessionDistance(workout: Workout): Promise<number | null> {
    if (!(await initialised())) return null;
    const range = between(workout.startedAt, workout.endedAt);
    const total = await aggregateRecord({ recordType: 'Distance', ...range });
    const metres = total.DISTANCE.inMeters;
    return Number.isFinite(metres) && metres > 0 ? metres : null;
  }

  async function sleepSpans(from: Date, to: Date) {
    if (!(await initialised())) return [];
    const { records } = await readRecords('SleepSession', {
      ...between(from, to),
      ascendingOrder: true,
    });
    return asleepFromAndroid(records);
  }

  async function restingHeart(from: Date, to: Date) {
    if (!(await initialised())) return [];
    const { records } = await readRecords('RestingHeartRate', {
      ...between(from, to),
      ascendingOrder: true,
    });
    return meanByDay(
      records.map((each) => ({ at: new Date(each.time), value: each.beatsPerMinute })),
    );
  }

  return Object.freeze({
    requestKind: (kind: MoreKind) => requestKind(initialised, kind),
    stepsByDay,
    sessionDistance,
    sleepSpans,
    restingHeart,
  });
}
