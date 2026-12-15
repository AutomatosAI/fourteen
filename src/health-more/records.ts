// US-210's records from the two stores in the app's shapes, pure: steps totals, a resting heart
// rate a day, and stretches asleep. Each figure is read on the phone and shown to the person only;
// nothing here is sent or logged. A record that cannot be read (no date, a value that is not a
// number) is left out, never guessed. Days are the phone's own local dates.

import { localDateOf } from '../lib/local-day';
import type { DayFigure, SleepSpan } from '../health/types';

const isDate = (value: Date) => !Number.isNaN(value.getTime());

/** A figure read at a moment: a resting heart rate sample. */
export type TimedValue = Readonly<{ at: Date; value: number }>;

/** Each local day's mean of the values read on it, oldest day first. */
export function meanByDay(values: readonly TimedValue[]): readonly DayFigure[] {
  const usable = values.filter((each) => isDate(each.at) && Number.isFinite(each.value));
  const days = [...new Set(usable.map((each) => localDateOf(each.at)))].sort();
  return days.map((day) => {
    const onDay = usable.filter((each) => localDateOf(each.at) === day);
    const total = onDay.reduce((sum, each) => sum + each.value, 0);
    return { day, value: total / onDay.length };
  });
}

/** HealthKit's statistics for one interval: its start and its summed quantity. */
export type AppleStatistics = Readonly<{
  startDate?: Date;
  sumQuantity?: Readonly<{ quantity: number }>;
}>;

/** HealthKit's day-by-day step totals as figures for the days asked; a day with none is left out. */
export function stepsFromApple(
  found: readonly AppleStatistics[],
  days: readonly string[],
): readonly DayFigure[] {
  return found.flatMap((each): DayFigure[] => {
    if (each.startDate === undefined || each.sumQuantity === undefined) return [];
    const start = new Date(each.startDate);
    const value = each.sumQuantity.quantity;
    if (!isDate(start) || !Number.isFinite(value)) return [];
    const day = localDateOf(start);
    return days.includes(day) ? [{ day, value: Math.round(value) }] : [];
  });
}

/** HKCategoryValueSleepAnalysis: asleep (unspecified), core, deep and REM. In bed and awake are not. */
const APPLE_ASLEEP: ReadonlySet<number> = new Set([1, 3, 4, 5]);

/** An Apple Health sleep-analysis sample. */
export type AppleSleep = Readonly<{ startDate: Date; endDate: Date; value: number }>;

function spanOf(fromRaw: Date | string, toRaw: Date | string): SleepSpan | null {
  const from = new Date(fromRaw);
  const to = new Date(toRaw);
  if (!isDate(from) || !isDate(to) || to.getTime() <= from.getTime()) return null;
  return { from, to };
}

export function asleepFromApple(samples: readonly AppleSleep[]): readonly SleepSpan[] {
  return samples
    .filter((sample) => APPLE_ASLEEP.has(sample.value))
    .map((sample) => spanOf(sample.startDate, sample.endDate))
    .filter((span) => span !== null);
}

/** Health Connect's SleepStageType: sleeping, light, deep and REM. Awake and out of bed are not. */
const ANDROID_ASLEEP: ReadonlySet<number> = new Set([2, 4, 5, 6]);

/** A Health Connect sleep session; with no stages, the whole session counts as asleep. */
export type AndroidSleep = Readonly<{
  startTime: string;
  endTime: string;
  stages?: readonly Readonly<{ startTime: string; endTime: string; stage: number }>[];
}>;

export function asleepFromAndroid(sessions: readonly AndroidSleep[]): readonly SleepSpan[] {
  return sessions.flatMap((session) => {
    const stages = session.stages ?? [];
    if (stages.length === 0) {
      const whole = spanOf(session.startTime, session.endTime);
      return whole === null ? [] : [whole];
    }
    return stages
      .filter((stage) => ANDROID_ASLEEP.has(stage.stage))
      .map((stage) => spanOf(stage.startTime, stage.endTime))
      .filter((span) => span !== null);
  });
}

const HOUR_MS = 60 * 60 * 1000;

/** Overlapping stretches (a watch and a phone both counting) merged, so no minute counts twice. */
export function mergedSpans(spans: readonly SleepSpan[]): readonly SleepSpan[] {
  const sorted = [...spans].sort((a, b) => a.from.getTime() - b.from.getTime());
  return sorted.reduce<readonly SleepSpan[]>((merged, span) => {
    const last = merged.at(-1);
    if (last === undefined || span.from.getTime() > last.to.getTime()) return [...merged, span];
    const to = span.to.getTime() > last.to.getTime() ? span.to : last.to;
    return [...merged.slice(0, -1), { from: last.from, to }];
  }, []);
}

/** Hours asleep by the local day each stretch ended on (the morning woken), oldest first. */
export function hoursByNight(spans: readonly SleepSpan[]): readonly DayFigure[] {
  const merged = mergedSpans(spans);
  const days = [...new Set(merged.map((span) => localDateOf(span.to)))].sort();
  return days.map((day) => {
    const ms = merged
      .filter((span) => localDateOf(span.to) === day)
      .reduce((sum, span) => sum + (span.to.getTime() - span.from.getTime()), 0);
    return { day, value: ms / HOUR_MS };
  });
}

/** Metres in one of each length unit a store may name (HealthKit's own words and its short ones). */
const METRES_IN: Readonly<Record<string, number>> = Object.freeze({
  m: 1,
  meter: 1,
  meters: 1,
  metre: 1,
  metres: 1,
  km: 1000,
  mi: 1609.344,
  ft: 0.3048,
  yd: 0.9144,
});

/**
 * A distance in metres from the quantity and unit a store reported, or null for a unit this does
 * not know, or a quantity that is not a positive number. @kingstinct/react-native-healthkit 16.2.0
 * reports a workout's totalDistance as `{ unit: "meters" }` (ios/WorkoutProxy.swift).
 */
export function metresOf(quantity: number, unit: string): number | null {
  const factor = METRES_IN[unit.trim().toLowerCase()];
  if (factor === undefined || !Number.isFinite(quantity) || !(quantity > 0)) return null;
  return quantity * factor;
}
