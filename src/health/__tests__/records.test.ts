// The stores' records in the app's shapes (records.ts): each workout type the app names is the
// number the libraries' own tables give it (read from the installed libraries, so a renumbering
// fails here, not on a phone), anything else is "Other", and a record that cannot be read is
// dropped rather than guessed.

import { createRequire } from 'node:module';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import type { CheckInType } from '../../today/schemas';
import {
  androidTypeOf,
  appleTypeOf,
  weightFromAndroid,
  weightFromApple,
  workoutFromAndroid,
  workoutFromApple,
} from '../records';

const load = createRequire(__filename);
const MODULES = join(__dirname, '..', '..', '..', 'node_modules');
const { WorkoutActivityType } = load(
  join(MODULES, '@kingstinct/react-native-healthkit/lib/commonjs/generated/healthkit.generated.js'),
) as { WorkoutActivityType: Record<string, number> };
const { ExerciseType } = load(
  join(MODULES, 'react-native-health-connect/lib/commonjs/constants.js'),
) as { ExerciseType: Record<string, number> };

const APPLE: Readonly<Record<string, CheckInType>> = {
  traditionalStrengthTraining: 'strength',
  functionalStrengthTraining: 'strength',
  coreTraining: 'strength',
  running: 'run',
  walking: 'walk',
  hiking: 'walk',
  cycling: 'cycle',
  swimming: 'swim',
  highIntensityIntervalTraining: 'hiit',
  crossTraining: 'hiit',
  mixedCardio: 'hiit',
  yoga: 'yoga',
  pilates: 'yoga',
  americanFootball: 'sport',
  australianFootball: 'sport',
  badminton: 'sport',
  basketball: 'sport',
  boxing: 'sport',
  cricket: 'sport',
  golf: 'sport',
  hockey: 'sport',
  rugby: 'sport',
  soccer: 'sport',
  squash: 'sport',
  tennis: 'sport',
  kickboxing: 'sport',
};

const ANDROID: Readonly<Record<string, CheckInType>> = {
  STRENGTH_TRAINING: 'strength',
  WEIGHTLIFTING: 'strength',
  CALISTHENICS: 'strength',
  RUNNING: 'run',
  RUNNING_TREADMILL: 'run',
  WALKING: 'walk',
  HIKING: 'walk',
  BIKING: 'cycle',
  BIKING_STATIONARY: 'cycle',
  SWIMMING_OPEN_WATER: 'swim',
  SWIMMING_POOL: 'swim',
  HIGH_INTENSITY_INTERVAL_TRAINING: 'hiit',
  BOOT_CAMP: 'hiit',
  YOGA: 'yoga',
  PILATES: 'yoga',
  BASKETBALL: 'sport',
  BOXING: 'sport',
  FOOTBALL_AMERICAN: 'sport',
  FOOTBALL_AUSTRALIAN: 'sport',
  RUGBY: 'sport',
  SOCCER: 'sport',
  TABLE_TENNIS: 'sport',
  TENNIS: 'sport',
};

const START = new Date(Date.UTC(2027, 0, 16, 18, 10));
const END = new Date(Date.UTC(2027, 0, 16, 19, 2));

describe('workout types', () => {
  it('names each Apple Health activity by the library’s own number', () => {
    for (const [name, type] of Object.entries(APPLE)) {
      const number = WorkoutActivityType[name];
      expect(number, name).toBeTypeOf('number');
      expect(appleTypeOf(number as number), name).toBe(type);
    }
    expect(appleTypeOf(WorkoutActivityType.archery as number)).toBe('other');
  });

  it('names each Health Connect exercise by the library’s own number', () => {
    for (const [name, type] of Object.entries(ANDROID)) {
      const number = ExerciseType[name];
      expect(number, name).toBeTypeOf('number');
      expect(androidTypeOf(number as number), name).toBe(type);
    }
    expect(androidTypeOf(ExerciseType.OTHER_WORKOUT as number)).toBe('other');
  });
});

describe('workouts', () => {
  it('reads an Apple Health workout', () => {
    const raw = { uuid: 'hk-1', startDate: START, endDate: END, workoutActivityType: 50 };
    expect(workoutFromApple(raw)).toEqual({
      id: 'hk-1',
      startedAt: START,
      endedAt: END,
      type: 'strength',
    });
  });

  it('reads a Health Connect session', () => {
    const raw = {
      startTime: START.toISOString(),
      endTime: END.toISOString(),
      exerciseType: 56,
      metadata: { id: 'hc-1' },
    };
    expect(workoutFromAndroid(raw)).toEqual({
      id: 'hc-1',
      startedAt: START,
      endedAt: END,
      type: 'run',
    });
  });

  it('drops a record with no id or a time that is not one', () => {
    expect(
      workoutFromApple({ uuid: '', startDate: START, endDate: END, workoutActivityType: 50 }),
    ).toBeNull();
    expect(
      workoutFromApple({
        uuid: 'x',
        startDate: new Date('no'),
        endDate: END,
        workoutActivityType: 50,
      }),
    ).toBeNull();
    expect(
      workoutFromAndroid({
        startTime: START.toISOString(),
        endTime: END.toISOString(),
        exerciseType: 56,
      }),
    ).toBeNull();
    expect(
      workoutFromAndroid({
        startTime: 'no',
        endTime: END.toISOString(),
        exerciseType: 56,
        metadata: { id: 'x' },
      }),
    ).toBeNull();
  });
});

describe('weights', () => {
  it('reads kilograms from both stores', () => {
    expect(weightFromApple({ quantity: 87.3, unit: 'kg', startDate: START })).toEqual({
      kg: 87.3,
      at: START,
    });
    expect(weightFromAndroid({ time: START.toISOString(), weight: { inKilograms: 87.3 } })).toEqual(
      {
        kg: 87.3,
        at: START,
      },
    );
  });

  it('drops a reading in another unit, or one that is not a number', () => {
    expect(weightFromApple({ quantity: 192, unit: 'lb', startDate: START })).toBeNull();
    expect(weightFromApple({ quantity: Number.NaN, unit: 'kg', startDate: START })).toBeNull();
    expect(weightFromAndroid({ time: 'no', weight: { inKilograms: 87.3 } })).toBeNull();
  });
});
