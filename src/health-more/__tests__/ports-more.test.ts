// US-210's reads in the two port files (src/health/native.ts and native.android.ts, through
// apple.ts and android.ts), each over a fake of its library: each kind asked for on its own and
// only to read, and the stores' records in the app's shapes.

import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { localDateOf } from '../../lib/local-day';
import { logger } from '../../lib/logger';

const START = new Date(2027, 0, 17, 18, 10);
const END = new Date(2027, 0, 17, 19, 2);
const WORKOUT = { id: 'w-1', startedAt: START, endedAt: END, type: 'run' as const };

const kit = vi.hoisted(() => ({
  requestAuthorization: vi.fn(async (_: unknown) => true),
  queryWorkoutSamples: vi.fn(async (_: unknown) => [] as unknown[]),
  queryQuantitySamples: vi.fn(async (_: string, __: unknown) => [] as unknown[]),
  queryCategorySamples: vi.fn(async (_: string, __: unknown) => [] as unknown[]),
  queryStatisticsCollectionForQuantity: vi.fn(
    async (_: string, __: unknown, ___: unknown, ____: unknown, _____: unknown) => [] as unknown[],
  ),
}));

const connect = vi.hoisted(() => ({
  initialize: vi.fn(async () => true),
  requestPermission: vi.fn(async (asked: unknown) => asked as unknown[]),
  readRecords: vi.fn(async (_: string, __: unknown) => ({ records: [] as unknown[] })),
  aggregateRecord: vi.fn(async (_: unknown) => ({}) as unknown),
}));

vi.mock('@kingstinct/react-native-healthkit', () => ({
  isHealthDataAvailableAsync: async () => true,
  ...kit,
}));

vi.mock('react-native-health-connect', () => ({
  SdkAvailabilityStatus: { SDK_AVAILABLE: 3 },
  getSdkStatus: async () => 3,
  getGrantedPermissions: async () => [],
  openHealthConnectSettings: vi.fn(),
  ...connect,
}));

async function ports() {
  const apple = (await import('../../health/native')).healthPort;
  const android = (await import('../../health/native.android')).healthPort;
  return { apple, android };
}

// the first import is the slow part, and no test's to pay for
beforeAll(async () => {
  await ports();
}, 60_000);

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
});

describe('Apple Health, US-210', () => {
  it('asks for each kind on its own, only to read', async () => {
    const { apple } = await ports();
    await apple.requestKind('steps');
    await apple.requestKind('sleep');
    await apple.requestKind('restingHeart');
    await apple.requestKind('distance');
    expect(kit.requestAuthorization.mock.calls).toEqual([
      [{ toRead: ['HKQuantityTypeIdentifierStepCount'] }],
      [{ toRead: ['HKCategoryTypeIdentifierSleepAnalysis'] }],
      [{ toRead: ['HKQuantityTypeIdentifierRestingHeartRate'] }],
      [
        {
          toRead: [
            'HKWorkoutTypeIdentifier',
            'HKQuantityTypeIdentifierDistanceWalkingRunning',
            'HKQuantityTypeIdentifierDistanceCycling',
            'HKQuantityTypeIdentifierDistanceSwimming',
          ],
        },
      ],
    ]);
    kit.requestAuthorization.mockRejectedValueOnce(new Error('no'));
    expect(await apple.requestKind('steps')).toBe('failed');
  });

  it('reads the day totals HealthKit sums, for the days asked', async () => {
    const { apple } = await ports();
    kit.queryStatisticsCollectionForQuantity.mockResolvedValueOnce([
      { startDate: new Date(2027, 0, 18), sumQuantity: { quantity: 6240.4 } },
      { startDate: new Date(2027, 0, 19) },
    ]);
    expect(await apple.stepsByDay(['2027-01-18', '2027-01-19'])).toEqual([
      { day: '2027-01-18', value: 6240 },
    ]);
    const call = kit.queryStatisticsCollectionForQuantity.mock.calls[0];
    expect(call?.[0]).toBe('HKQuantityTypeIdentifierStepCount');
    expect(call?.[1]).toEqual(['cumulativeSum']);
    expect(call?.[3]).toEqual({ day: 1 });
  });

  it('reads a session’s own distance in metres, and nothing for another workout', async () => {
    const { apple } = await ports();
    kit.queryWorkoutSamples.mockResolvedValue([
      { uuid: 'w-1', totalDistance: { unit: 'm', quantity: 5230 } },
    ]);
    expect(await apple.sessionDistance(WORKOUT)).toBe(5230);
    expect(await apple.sessionDistance({ ...WORKOUT, id: 'w-2' })).toBeNull();
    kit.queryWorkoutSamples.mockResolvedValue([]);
  });

  it('reads asleep stretches (not in bed or awake) and a resting heart rate a day', async () => {
    const { apple } = await ports();
    kit.queryCategorySamples.mockResolvedValueOnce([
      { startDate: START, endDate: END, value: 3 },
      { startDate: START, endDate: END, value: 0 },
      { startDate: START, endDate: END, value: 2 },
    ]);
    kit.queryQuantitySamples.mockResolvedValueOnce([
      { quantity: 60, startDate: START },
      { quantity: 62, startDate: END },
    ]);
    expect(await apple.sleepSpans(START, END)).toEqual([{ from: START, to: END }]);
    expect(await apple.restingHeart(START, END)).toEqual([{ day: localDateOf(START), value: 61 }]);
    expect(kit.queryQuantitySamples.mock.calls[0]?.[0]).toBe(
      'HKQuantityTypeIdentifierRestingHeartRate',
    );
  });
});

describe('Health Connect, US-210', () => {
  it('asks for each kind on its own, only to read, and says whether it was granted', async () => {
    const { android } = await ports();
    expect(await android.requestKind('steps')).toBe('granted');
    expect(await android.requestKind('restingHeart')).toBe('granted');
    expect(connect.requestPermission.mock.calls).toEqual([
      [[{ accessType: 'read', recordType: 'Steps' }]],
      [[{ accessType: 'read', recordType: 'RestingHeartRate' }]],
    ]);
    connect.requestPermission.mockResolvedValueOnce([]);
    expect(await android.requestKind('sleep')).toBe('refused');
  });

  it('reads steps and a session’s distance from Health Connect’s own totals', async () => {
    const { android } = await ports();
    connect.aggregateRecord.mockResolvedValueOnce({ COUNT_TOTAL: 812 });
    expect(await android.stepsByDay(['2027-01-18'])).toEqual([{ day: '2027-01-18', value: 812 }]);
    connect.aggregateRecord.mockResolvedValueOnce({ DISTANCE: { inMeters: 4100 } });
    expect(await android.sessionDistance(WORKOUT)).toBe(4100);
    connect.aggregateRecord.mockResolvedValueOnce({ DISTANCE: { inMeters: 0 } });
    expect(await android.sessionDistance(WORKOUT)).toBeNull();
  });

  it('reads asleep stages, and a resting heart rate a day', async () => {
    const { android } = await ports();
    connect.readRecords
      .mockResolvedValueOnce({
        records: [
          {
            startTime: START.toISOString(),
            endTime: END.toISOString(),
            stages: [
              { startTime: START.toISOString(), endTime: END.toISOString(), stage: 5 },
              { startTime: START.toISOString(), endTime: END.toISOString(), stage: 1 },
            ],
          },
        ],
      })
      .mockResolvedValueOnce({ records: [{ time: START.toISOString(), beatsPerMinute: 58 }] });
    expect(await android.sleepSpans(START, END)).toEqual([{ from: START, to: END }]);
    expect(await android.restingHeart(START, END)).toEqual([
      { day: localDateOf(START), value: 58 },
    ]);
    expect(connect.readRecords.mock.calls.map((call) => call[0])).toEqual([
      'SleepSession',
      'RestingHeartRate',
    ]);
  });
});
