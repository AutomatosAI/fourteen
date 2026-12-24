// The stores' records in the app's shapes (records.ts): each workout type the app names is the
// number the libraries' own tables give it (read from the installed libraries, so a renumbering
// fails here, not on a phone), anything else is "Other", and a record that cannot be read is
// dropped rather than guessed.

import { createRequire } from 'node:module';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { CHECK_IN_TYPES, type CheckInType } from '../../today/schemas';
import {
  androidTypeOf,
  APPLE_ACTIVITY,
  appleTypeOf,
  WATCH_MARKS,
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

describe('what Apple Health is told a workout is', () => {
  it('reads back as the same type; a sport is known by the watch’s own mark', () => {
    for (const type of CHECK_IN_TYPES) {
      const back = appleTypeOf(APPLE_ACTIVITY[type]);
      expect(back, type).toBe(type === 'sport' ? 'other' : type);
      expect(Object.values(WorkoutActivityType), type).toContain(APPLE_ACTIVITY[type]);
    }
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

  describe('one the watch saved (PRD-009 US-908)', () => {
    const raw = { uuid: 'hk-1', startDate: START, endDate: END, workoutActivityType: 50 };
    const marked = (minutes: unknown, type: unknown = 'sport', more: object = {}) =>
      workoutFromApple({
        ...raw,
        metadata: { [WATCH_MARKS.minutes]: minutes, [WATCH_MARKS.type]: type, ...more },
      });

    it('says the minutes it took and its type', () => {
      const own = { minutes: 44, type: 'sport' };
      expect(marked(44)).toMatchObject(own);
      // what Apple writes beside them changes nothing
      expect(marked(44, 'sport', { HKTimeZone: 'Europe/Lisbon' })).toMatchObject(own);
      expect(marked(52)).toMatchObject({ minutes: 52 });
    });

    it('marks that cannot be so are left out: it is read as any other', () => {
      const plain = { id: 'hk-1', startedAt: START, endedAt: END, type: 'strength' };
      const wrong = [
        marked(53), // longer than it lasted
        marked(0),
        marked(12.5),
        marked('44'),
        marked(44, 'chess'),
        workoutFromApple({ ...raw, metadata: { [WATCH_MARKS.minutes]: 44 } }),
        workoutFromApple({ ...raw, metadata: {} }),
        workoutFromApple({ ...raw, metadata: null }),
      ];
      for (const read of wrong) expect(read).toEqual(plain);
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
