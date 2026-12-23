// The iPhone file (native.ts, HealthKit) and the Android file (native.android.ts, Health Connect)
// behind the one HealthPort, each over a fake of its library, held to the same contract as the fake
// the other tests use: read only, weight asked for only when it is on, records in the app's shapes,
// a prompt that cannot show answered false, and a phone without the store told which.

import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { logger } from '../../lib/logger';
import type { HealthPort } from '../types';
import { fakePort } from './fake-port';

const START = new Date(Date.UTC(2027, 0, 17, 18, 10));
const END = new Date(Date.UTC(2027, 0, 17, 19, 2));

const kit = vi.hoisted(() => ({
  available: true,
  requestAuthorization: vi.fn(async (_: unknown) => true),
  queryWorkoutSamples: vi.fn(async (_: unknown) => [] as unknown[]),
  queryQuantitySamples: vi.fn(async (_: string, __: unknown) => [] as unknown[]),
  queryCategorySamples: vi.fn(async (_: string, __: unknown) => [] as unknown[]),
  queryStatisticsCollectionForQuantity: vi.fn(
    async (_: string, __: unknown, ___: unknown, ____: unknown, _____: unknown) => [] as unknown[],
  ),
}));

const connect = vi.hoisted(() => ({
  status: 3,
  initialize: vi.fn(async () => true),
  requestPermission: vi.fn(async (asked: unknown) => asked as unknown[]),
  getGrantedPermissions: vi.fn(
    async () => [{ accessType: 'read', recordType: 'ExerciseSession' }] as unknown[],
  ),
  readRecords: vi.fn(async (_: string, __: unknown) => ({ records: [] as unknown[] })),
  aggregateRecord: vi.fn(
    async (_: unknown) => ({ COUNT_TOTAL: 0, DISTANCE: { inMeters: 0 } }) as unknown,
  ),
  openHealthConnectSettings: vi.fn(),
}));

vi.mock('@kingstinct/react-native-healthkit', () => ({
  isHealthDataAvailableAsync: async () => kit.available,
  requestAuthorization: kit.requestAuthorization,
  queryWorkoutSamples: kit.queryWorkoutSamples,
  queryQuantitySamples: kit.queryQuantitySamples,
  queryCategorySamples: kit.queryCategorySamples,
  queryStatisticsCollectionForQuantity: kit.queryStatisticsCollectionForQuantity,
}));

vi.mock('react-native-health-connect', () => ({
  SdkAvailabilityStatus: {
    SDK_UNAVAILABLE: 1,
    SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED: 2,
    SDK_AVAILABLE: 3,
  },
  getSdkStatus: async () => connect.status,
  initialize: connect.initialize,
  requestPermission: connect.requestPermission,
  getGrantedPermissions: connect.getGrantedPermissions,
  readRecords: connect.readRecords,
  aggregateRecord: connect.aggregateRecord,
  openHealthConnectSettings: connect.openHealthConnectSettings,
}));

async function ports(): Promise<Readonly<Record<string, HealthPort>>> {
  const apple = (await import('../native')).healthPort;
  const android = (await import('../native.android')).healthPort;
  return { apple, android, fake: fakePort() };
}

// the first import is the slow part, and no test's to pay for
beforeAll(async () => {
  await ports();
}, 60_000);

beforeEach(() => {
  vi.clearAllMocks();
  kit.available = true;
  connect.status = 3;
  vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
});

describe('one interface on both phones', () => {
  it('each answers every part of HealthPort', async () => {
    for (const [name, port] of Object.entries(await ports())) {
      expect(['apple', 'health-connect'], name).toContain(port.source);
      expect(await port.availability(), name).toBe('available');
      expect(await port.requestRead({ weight: false }), name).toBe('granted');
      expect(await port.canRead('workouts'), name).toBe(true);
      expect(await port.workouts(START, END), name).toEqual([]);
      expect(await port.weights(START, END), name).toEqual([]);
      expect(() => port.openSettings(), name).not.toThrow();
      expect(await port.requestKind('sleep'), name).toBe('granted');
      expect(await port.stepsByDay([]), name).toEqual([]);
      expect(await port.sleepSpans(START, END), name).toEqual([]);
      expect(await port.restingHeart(START, END), name).toEqual([]);
    }
  });
});

describe('Apple Health (native.ts)', () => {
  it('asks to read workouts, and body mass only with weight on; never to write', async () => {
    const { apple } = await ports();
    await apple.requestRead({ weight: false });
    await apple.requestRead({ weight: true });
    expect(kit.requestAuthorization.mock.calls).toEqual([
      [{ toRead: ['HKWorkoutTypeIdentifier'] }],
      [{ toRead: ['HKWorkoutTypeIdentifier', 'HKQuantityTypeIdentifierBodyMass'] }],
    ]);
  });

  it('reads workouts and kilograms in the app’s shapes, dropping what it cannot read', async () => {
    const { apple } = await ports();
    kit.queryWorkoutSamples.mockResolvedValueOnce([
      { uuid: 'hk-1', startDate: START, endDate: END, workoutActivityType: 37 },
      { uuid: '', startDate: START, endDate: END, workoutActivityType: 37 },
    ]);
    kit.queryQuantitySamples.mockResolvedValueOnce([
      { quantity: 87.3, unit: 'kg', startDate: START },
    ]);
    expect(await apple.workouts(START, END)).toEqual([
      { id: 'hk-1', startedAt: START, endedAt: END, type: 'run' },
    ]);
    expect(await apple.weights(START, END)).toEqual([{ kg: 87.3, at: START }]);
    expect(kit.queryQuantitySamples.mock.calls[0]?.[1]).toMatchObject({ unit: 'kg' });
  });

  it('a prompt that cannot show is false; a phone without Health is unsupported', async () => {
    const { apple } = await ports();
    kit.requestAuthorization.mockRejectedValueOnce(new Error('no'));
    expect(await apple.requestRead({ weight: false })).toBe('failed');
    kit.available = false;
    expect(await apple.availability()).toBe('unsupported');
  });
});

describe('Health Connect (native.android.ts)', () => {
  it('asks to read exercise, and weight only with weight on', async () => {
    const { android } = await ports();
    await android.requestRead({ weight: false });
    await android.requestRead({ weight: true });
    expect(connect.requestPermission.mock.calls).toEqual([
      [[{ accessType: 'read', recordType: 'ExerciseSession' }]],
      [
        [
          { accessType: 'read', recordType: 'ExerciseSession' },
          { accessType: 'read', recordType: 'Weight' },
        ],
      ],
    ]);
  });

  it('reads sessions and weights in the app’s shapes, between the two moments', async () => {
    const { android } = await ports();
    connect.readRecords
      .mockResolvedValueOnce({
        records: [
          {
            startTime: START.toISOString(),
            endTime: END.toISOString(),
            exerciseType: 70,
            metadata: { id: 'hc-1' },
          },
        ],
      })
      .mockResolvedValueOnce({
        records: [{ time: START.toISOString(), weight: { inKilograms: 87.3 } }],
      });
    expect(await android.workouts(START, END)).toEqual([
      { id: 'hc-1', startedAt: START, endedAt: END, type: 'strength' },
    ]);
    expect(await android.weights(START, END)).toEqual([{ kg: 87.3, at: START }]);
    expect(connect.readRecords.mock.calls[0]).toEqual([
      'ExerciseSession',
      {
        timeRangeFilter: {
          operator: 'between',
          startTime: START.toISOString(),
          endTime: END.toISOString(),
        },
        ascendingOrder: true,
      },
    ]);
  });

  it('answers whether exercise was granted, not merely that the prompt showed (review)', async () => {
    const { android } = await ports();
    connect.requestPermission.mockResolvedValueOnce([]);
    expect(await android.requestRead({ weight: false })).toBe('refused');
    connect.requestPermission.mockResolvedValueOnce([{ accessType: 'read', recordType: 'Weight' }]);
    expect(await android.requestRead({ weight: true })).toBe('refused');
    connect.requestPermission.mockRejectedValueOnce(new Error('no'));
    expect(await android.requestRead({ weight: false })).toBe('failed');
  });

  it('checks the granted permissions before a read, weight on its own', async () => {
    const { android } = await ports();
    expect(await android.canRead('workouts')).toBe(true);
    expect(await android.canRead('weight')).toBe(false);
    connect.getGrantedPermissions.mockResolvedValueOnce([]);
    expect(await android.canRead('workouts')).toBe(false);
    connect.getGrantedPermissions.mockRejectedValueOnce(new Error('gone'));
    expect(await android.canRead('workouts')).toBe(false);
  });

  it('tells a phone without Health Connect, or with an old one, which it is', async () => {
    const { android } = await ports();
    connect.status = 1;
    expect(await android.availability()).toBe('not-installed');
    connect.status = 2;
    expect(await android.availability()).toBe('needs-update');
  });

  it('opens Health Connect’s own settings', async () => {
    const { android } = await ports();
    android.openSettings();
    expect(connect.openHealthConnectSettings).toHaveBeenCalledOnce();
  });
});
