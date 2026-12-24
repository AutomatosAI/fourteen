// The two stores' records in the app's shapes, pure: an Apple Health workout or body-mass sample,
// and a Health Connect exercise session or weight record, each as a Workout or a WeightReading. A
// workout's type is mapped to the nine check-in types (docs/api.md CHECK_IN_TYPES); anything not
// named is "other". Activity numbers are the stores' own: HealthKit's HKWorkoutActivityType and
// Health Connect's ExerciseSessionRecord exercise types, as the two libraries define them. A record
// that cannot be read (no date, a weight that is not a number) is left out, never guessed. A workout
// done with Fourteen on an Apple Watch carries two marks of its own: the minutes it took, pauses left
// out, and its type (targets/watch/Core/Sources/FourteenCore/SessionPlan.swift writes them).

import { z } from 'zod';

import { MINUTES_MOST } from '../today/check-in';
import { CheckInTypeSchema, type CheckInType } from '../today/schemas';
import type { WeightReading, Workout } from './types';

/** HKWorkoutActivityType (@kingstinct/react-native-healthkit's generated enum). */
const APPLE_TYPES: Readonly<Record<number, CheckInType>> = Object.freeze({
  50: 'strength', // traditionalStrengthTraining
  20: 'strength', // functionalStrengthTraining
  59: 'strength', // coreTraining
  37: 'run', // running
  52: 'walk', // walking
  24: 'walk', // hiking
  13: 'cycle', // cycling
  46: 'swim', // swimming
  63: 'hiit', // highIntensityIntervalTraining
  11: 'hiit', // crossTraining
  73: 'hiit', // mixedCardio
  57: 'yoga', // yoga
  66: 'yoga', // pilates
  1: 'sport', // americanFootball
  3: 'sport', // australianFootball
  4: 'sport', // badminton
  6: 'sport', // basketball
  8: 'sport', // boxing
  10: 'sport', // cricket
  21: 'sport', // golf
  25: 'sport', // hockey
  36: 'sport', // rugby
  41: 'sport', // soccer
  43: 'sport', // squash
  48: 'sport', // tennis
  65: 'sport', // kickboxing
});

/**
 * What Apple Health is told a workout of each type is, when the watch is started for it (watch-start.ts)
 * and when the watch saves it. Read back it is the same type; "sport" names no one sport, so it is
 * Apple's "other" and the watch's own mark says which.
 */
export const APPLE_ACTIVITY: Readonly<Record<CheckInType, number>> = Object.freeze({
  strength: 50,
  run: 37,
  walk: 52,
  cycle: 13,
  swim: 46,
  hiit: 63,
  yoga: 57,
  sport: 3000,
  other: 3000,
});

/** Health Connect's ExerciseType (react-native-health-connect's constants). */
const ANDROID_TYPES: Readonly<Record<number, CheckInType>> = Object.freeze({
  70: 'strength', // STRENGTH_TRAINING
  81: 'strength', // WEIGHTLIFTING
  13: 'strength', // CALISTHENICS
  56: 'run', // RUNNING
  57: 'run', // RUNNING_TREADMILL
  79: 'walk', // WALKING
  37: 'walk', // HIKING
  8: 'cycle', // BIKING
  9: 'cycle', // BIKING_STATIONARY
  73: 'swim', // SWIMMING_OPEN_WATER
  74: 'swim', // SWIMMING_POOL
  36: 'hiit', // HIGH_INTENSITY_INTERVAL_TRAINING
  10: 'hiit', // BOOT_CAMP
  83: 'yoga', // YOGA
  48: 'yoga', // PILATES
  5: 'sport', // BASKETBALL
  11: 'sport', // BOXING
  28: 'sport', // FOOTBALL_AMERICAN
  29: 'sport', // FOOTBALL_AUSTRALIAN
  55: 'sport', // RUGBY
  64: 'sport', // SOCCER
  75: 'sport', // TABLE_TENNIS
  76: 'sport', // TENNIS
});

export function appleTypeOf(activity: number): CheckInType {
  return APPLE_TYPES[activity] ?? 'other';
}

export function androidTypeOf(exercise: number): CheckInType {
  return ANDROID_TYPES[exercise] ?? 'other';
}

const isDate = (value: Date) => !Number.isNaN(value.getTime());

/** The fields of an Apple Health workout the app reads. */
export type AppleWorkout = Readonly<{
  uuid: string;
  startDate: Date;
  endDate: Date;
  workoutActivityType: number;
  metadata?: unknown;
}>;

/** What Fourteen's watch app writes beside a workout it saves. */
export const WATCH_MARKS = Object.freeze({
  minutes: 'com.automatos.fourteen.minutes',
  type: 'com.automatos.fourteen.type',
});

const WatchMarksSchema = z.object({
  [WATCH_MARKS.minutes]: z.number().int().min(1).max(MINUTES_MOST),
  [WATCH_MARKS.type]: CheckInTypeSchema,
});

const MS_PER_MINUTE = 60_000;
/** A moment may lose a part of a millisecond on its way through the store. */
const CLOCK_SLACK_MS = 1_000;

/** The marks of a workout the watch saved; null for any other, or when they claim more than it lasted. */
function watchMarks(raw: AppleWorkout, lastedMs: number) {
  const read = WatchMarksSchema.safeParse(raw.metadata);
  if (!read.success) return null;
  const minutes = read.data[WATCH_MARKS.minutes];
  if (minutes === undefined || minutes * MS_PER_MINUTE > lastedMs + CLOCK_SLACK_MS) return null;
  return { minutes, type: read.data[WATCH_MARKS.type] };
}

export function workoutFromApple(raw: AppleWorkout): Workout | null {
  const startedAt = new Date(raw.startDate);
  const endedAt = new Date(raw.endDate);
  if (!isDate(startedAt) || !isDate(endedAt) || raw.uuid === '') return null;
  const plain = { id: raw.uuid, startedAt, endedAt, type: appleTypeOf(raw.workoutActivityType) };
  const marks = watchMarks(raw, endedAt.getTime() - startedAt.getTime());
  return marks === null ? plain : { ...plain, ...marks };
}

/** The fields of a Health Connect exercise session the app reads. */
export type AndroidSession = Readonly<{
  startTime: string;
  endTime: string;
  exerciseType: number;
  metadata?: Readonly<{ id?: string }>;
}>;

export function workoutFromAndroid(raw: AndroidSession): Workout | null {
  const startedAt = new Date(raw.startTime);
  const endedAt = new Date(raw.endTime);
  const id = raw.metadata?.id ?? '';
  if (!isDate(startedAt) || !isDate(endedAt) || id === '') return null;
  return { id, startedAt, endedAt, type: androidTypeOf(raw.exerciseType) };
}

/** An Apple Health body-mass sample, asked for in kilograms. */
export type AppleWeight = Readonly<{ quantity: number; unit: string; startDate: Date }>;

export function weightFromApple(raw: AppleWeight): WeightReading | null {
  const at = new Date(raw.startDate);
  if (raw.unit !== 'kg' || !Number.isFinite(raw.quantity) || !isDate(at)) return null;
  return { kg: raw.quantity, at };
}

/** A Health Connect weight record: the library answers every unit, kilograms among them. */
export type AndroidWeight = Readonly<{ time: string; weight: Readonly<{ inKilograms: number }> }>;

export function weightFromAndroid(raw: AndroidWeight): WeightReading | null {
  const at = new Date(raw.time);
  if (!Number.isFinite(raw.weight.inKilograms) || !isDate(at)) return null;
  return { kg: raw.weight.inKilograms, at };
}
