// Health Connect on Android (US-106), through react-native-health-connect: read only, the twin of
// native.ts. It asks to read exercise sessions, and weight only when the person switched weight on
// (android.permission.health.READ_EXERCISE and READ_WEIGHT, the only two app.json declares). A phone
// without Health Connect, or with one that needs an update, is told so and offered the check-in by
// hand (HealthAskScreen). Records become the app's shapes in records.ts; __tests__/ports.test.ts
// holds it to HealthPort over a fake of the library.

import {
  getSdkStatus,
  initialize,
  openHealthConnectSettings,
  readRecords,
  requestPermission,
  SdkAvailabilityStatus,
} from 'react-native-health-connect';

import { logger } from '../lib/logger';
import { weightFromAndroid, workoutFromAndroid } from './records';
import type { HealthAvailability, HealthPort, HealthScope, WeightReading, Workout } from './types';

const classOf = (error: unknown) => (error instanceof Error ? error.name : typeof error);

let ready: Promise<boolean> | null = null;

/** Health Connect is initialised once a launch, before any call. */
function initialised(): Promise<boolean> {
  ready ??= initialize().catch((error: unknown) => {
    logger.warn('[health] Health Connect did not start', classOf(error));
    ready = null;
    return false;
  });
  return ready;
}

async function availability(): Promise<HealthAvailability> {
  try {
    const status = await getSdkStatus();
    if (status === SdkAvailabilityStatus.SDK_AVAILABLE) return 'available';
    if (status === SdkAvailabilityStatus.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) {
      return 'needs-update';
    }
    return 'not-installed';
  } catch (error) {
    logger.warn('[health] could not ask whether Health Connect is here', classOf(error));
    return 'unsupported';
  }
}

async function requestRead(scope: HealthScope): Promise<boolean> {
  if (!(await initialised())) return false;
  try {
    const exercise = { accessType: 'read', recordType: 'ExerciseSession' } as const;
    const weight = { accessType: 'read', recordType: 'Weight' } as const;
    await requestPermission(scope.weight ? [exercise, weight] : [exercise]);
    return true;
  } catch (error) {
    logger.warn('[health] Health Connect did not show its prompt', classOf(error));
    return false;
  }
}

function between(from: Date, to: Date) {
  return {
    timeRangeFilter: {
      operator: 'between',
      startTime: from.toISOString(),
      endTime: to.toISOString(),
    },
    ascendingOrder: true,
  } as const;
}

async function workouts(from: Date, to: Date): Promise<readonly Workout[]> {
  if (!(await initialised())) return [];
  const { records } = await readRecords('ExerciseSession', between(from, to));
  return records.map(workoutFromAndroid).filter((each) => each !== null);
}

async function weights(from: Date, to: Date): Promise<readonly WeightReading[]> {
  if (!(await initialised())) return [];
  const { records } = await readRecords('Weight', between(from, to));
  return records.map(weightFromAndroid).filter((each) => each !== null);
}

export const healthPort: HealthPort = Object.freeze({
  source: 'health-connect',
  availability,
  requestRead,
  workouts,
  weights,
  openSettings: () => openHealthConnectSettings(),
});
