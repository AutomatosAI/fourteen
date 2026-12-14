// Weight, private (US-109, C-07, C-15): "Off" or "Only me", and with "Only me" the season's
// starting value and the latest value, both in kilograms, kept in the encrypted store on this phone
// only. No request, query key, cache entry or log line ever carries them (the tests over the
// request bodies, the query keys and the logs prove it). The values come from Health (Apple Health
// or Health Connect) where it has them, or are typed. Switching to "Off" forgets both. On a new
// phone nothing is here: with "Only me" again the starting value is read again from Health, and a
// typed one is asked for again. A new season starts its own starting value. Pure.

import { z } from 'zod';

import { DaySchema } from '../today/schemas';
import type { WeightReading } from '../health/types';

export const WEIGHT_STORAGE_KEY = 'fourteen.weight';

/** The kilograms a value may be: a typed slip ("8.2", "820") is refused, not kept. */
export const KG_FEWEST = 30;
export const KG_MOST = 300;
/** A reading this long before the season's first day still counts as its starting value. */
export const START_LOOKBACK_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;

export const WeightModeSchema = z.enum(['off', 'only_me']);
export type WeightMode = z.infer<typeof WeightModeSchema>;

const KgSchema = z.number().min(KG_FEWEST).max(KG_MOST);
const SourceSchema = z.enum(['health', 'typed']);

export const WeightStateSchema = z.object({
  mode: WeightModeSchema,
  /** The first day of the season the starting value belongs to. */
  season: DaySchema.nullable(),
  start: z.object({ kg: KgSchema, source: SourceSchema }).nullable(),
  /** The latest value; `at` in epoch milliseconds. */
  latest: z
    .object({ kg: KgSchema, at: z.number().int().nonnegative(), source: SourceSchema })
    .nullable(),
});
export type WeightState = z.infer<typeof WeightStateSchema>;

export const WEIGHT_OFF: WeightState = Object.freeze({
  mode: 'off',
  season: null,
  start: null,
  latest: null,
});

/** "Off" forgets every value; "Only me" starts with none until Health or the person gives one. */
export function withMode(state: WeightState, mode: WeightMode): WeightState {
  if (mode === 'off') return WEIGHT_OFF;
  return state.mode === 'only_me' ? state : { ...WEIGHT_OFF, mode: 'only_me' };
}

/** A new season starts its own starting value; the latest stays. */
export function forSeason(state: WeightState, startsOn: string): WeightState {
  if (state.mode === 'off' || state.season === startsOn) return state;
  return { ...state, season: startsOn, start: null };
}

const usable = (reading: WeightReading) => reading.kg >= KG_FEWEST && reading.kg <= KG_MOST;

/**
 * The season's starting value from Health: the last reading on or before the season's first day
 * (and no more than two weeks before it), else the first reading after. Readings oldest first.
 */
export function startFrom(
  readings: readonly WeightReading[],
  seasonStart: Date,
): WeightReading | null {
  const startMs = seasonStart.getTime();
  const fit = readings.filter(usable);
  const before = fit.filter(
    (reading) =>
      reading.at.getTime() <= startMs &&
      reading.at.getTime() >= startMs - START_LOOKBACK_DAYS * DAY_MS,
  );
  return before.at(-1) ?? fit.find((reading) => reading.at.getTime() > startMs) ?? null;
}

/** Health's readings for the season: a starting value where none is kept, and the latest. */
export function withReadings(
  state: WeightState,
  readings: readonly WeightReading[],
  seasonStart: Date,
): WeightState {
  if (state.mode === 'off') return state;
  const found = startFrom(readings, seasonStart);
  const last = readings.filter(usable).at(-1);
  const start = state.start ?? (found ? { kg: found.kg, source: 'health' as const } : null);
  const newer =
    last !== undefined && (state.latest === null || last.at.getTime() > state.latest.at);
  const latest = newer
    ? { kg: last.kg, at: last.at.getTime(), source: 'health' as const }
    : state.latest;
  return { ...state, start, latest };
}

/** A typed value: the season's starting value, or today's. */
export function withTyped(
  state: WeightState,
  which: 'start' | 'latest',
  kg: number,
  nowMs: number,
): WeightState {
  if (state.mode === 'off') return state;
  if (which === 'start') return { ...state, start: { kg, source: 'typed' } };
  return { ...state, latest: { kg, at: nowMs, source: 'typed' } };
}
