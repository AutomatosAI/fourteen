// Weight, private (US-109, C-07, C-15): "Off" or "Only me" on this phone, and with it each season's
// starting value (by the season's first day: two groups can have seasons that start on different
// days) and the latest value, all in kilograms, kept in the encrypted store on this phone only. No
// request, query key, cache entry or log line ever carries them (the tests over the request bodies,
// the query keys and the logs prove it). The values come from Health (Apple Health or Health
// Connect) where it has them, or are typed. Switching to "Off" forgets every value. On a new phone
// nothing is here: with "Only me" again the starting value is read again from Health, and a typed
// one is asked for again. A new season starts its own starting value.
//
// Share as percent (US-303) is kept here too, by group: which groups the person shares the percent
// with, the season it was worked out for, the last percent the server took and the figure it
// counts. Kilos are never in it. What is sent, and when, is src/weight-share; nothing in this folder
// talks to the server. An entry kept before (one season, no shares) still reads. Pure.

import { z } from 'zod';

import { DaySchema } from '../today/schemas';
import type { WeightReading } from '../health/types';

export const WEIGHT_STORAGE_KEY = 'fourteen.weight';

/** The kilograms a value may be: a typed slip ("8.2", "820") is refused, not kept. */
export const KG_FEWEST = 30;
export const KG_MOST = 300;
/** A reading this long before the season's first day still counts as its starting value. */
export const START_LOOKBACK_DAYS = 14;
/** Starting values kept for at most this many seasons: five groups' seasons, and the one before. */
export const SEASONS_KEPT = 6;
const DAY_MS = 24 * 60 * 60 * 1000;

export const WeightModeSchema = z.enum(['off', 'only_me']);
export type WeightMode = z.infer<typeof WeightModeSchema>;

const KgSchema = z.number().min(KG_FEWEST).max(KG_MOST);
const SourceSchema = z.enum(['health', 'typed']);
const StartSchema = z.object({ kg: KgSchema, source: SourceSchema });
/** `at` in epoch milliseconds. */
const LatestSchema = z.object({
  kg: KgSchema,
  at: z.number().int().nonnegative(),
  source: SourceSchema,
});
export type StartValue = z.infer<typeof StartSchema>;

/** One group's shared percent (US-303): never kilos. */
export const ShareSchema = z.object({
  /** The first day of the season the percent is worked out for. */
  season: DaySchema,
  /** The last percent the server took; null until one is (a share the server held already). */
  sent: z.number().nullable(),
  /** The figure the board counts, as the server last answered; null until it has. */
  counts: z.number().nullable(),
});
export type Share = z.infer<typeof ShareSchema>;

const CurrentSchema = z.object({
  mode: WeightModeSchema,
  /** Each season's starting value, by the season's first day. */
  starts: z.record(DaySchema, StartSchema),
  latest: LatestSchema.nullable(),
  /** The groups the percent is shared with, by group id. */
  shares: z.record(z.string().min(1), ShareSchema),
});
export type WeightState = z.infer<typeof CurrentSchema>;

/** The entry as kept before Share as percent: one season's starting value, no shares. */
const OlderSchema = z
  .object({
    mode: WeightModeSchema,
    season: DaySchema.nullable(),
    start: StartSchema.nullable(),
    latest: LatestSchema.nullable(),
  })
  .transform((older): WeightState => ({
    mode: older.mode,
    starts: older.season !== null && older.start !== null ? { [older.season]: older.start } : {},
    latest: older.latest,
    shares: {},
  }));

/** Reads the entry as kept now, or as an older app kept it. */
export const WeightStateSchema = z.union([CurrentSchema, OlderSchema]);

export const WEIGHT_OFF: WeightState = Object.freeze({
  mode: 'off',
  starts: Object.freeze({}),
  latest: null,
  shares: Object.freeze({}),
});

/**
 * "Off" forgets every value and every share (src/weight-share stops each share on the server
 * first); "Only me" starts with none until Health or the person gives one.
 */
export function withMode(state: WeightState, mode: WeightMode): WeightState {
  if (mode === 'off') return WEIGHT_OFF;
  return state.mode === 'only_me' ? state : { ...WEIGHT_OFF, mode: 'only_me' };
}

/** The season's starting value; null until Health or the person gives one. */
export function startOf(state: WeightState, seasonStartsOn: string): StartValue | null {
  return state.starts[seasonStartsOn] ?? null;
}

/** The newest SEASONS_KEPT seasons' starting values, with this one set. */
function withStart(state: WeightState, seasonStartsOn: string, start: StartValue): WeightState {
  const days = [
    ...Object.keys(state.starts).filter((day) => day !== seasonStartsOn),
    seasonStartsOn,
  ]
    .sort()
    .slice(-SEASONS_KEPT);
  const all: Record<string, StartValue> = { ...state.starts, [seasonStartsOn]: start };
  return { ...state, starts: Object.fromEntries(days.map((day) => [day, all[day] as StartValue])) };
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

/** The season's first day, and its first moment on the phone's clock. */
export type SeasonStart = Readonly<{ startsOn: string; at: Date }>;

/** Health's readings for the season: a starting value where none is kept, and the latest. */
export function withReadings(
  state: WeightState,
  readings: readonly WeightReading[],
  season: SeasonStart,
): WeightState {
  if (state.mode === 'off') return state;
  const found = startOf(state, season.startsOn) === null ? startFrom(readings, season.at) : null;
  const last = readings.filter(usable).at(-1);
  const newer =
    last !== undefined && (state.latest === null || last.at.getTime() > state.latest.at);
  const latest = newer
    ? { kg: last.kg, at: last.at.getTime(), source: 'health' as const }
    : state.latest;
  const started =
    found === null ? state : withStart(state, season.startsOn, { kg: found.kg, source: 'health' });
  return latest === state.latest && started === state ? state : { ...started, latest };
}

/** A typed value: the season's starting value, or today's. */
export function withTyped(
  state: WeightState,
  which: 'start' | 'latest',
  kg: number,
  nowMs: number,
  seasonStartsOn: string,
): WeightState {
  if (state.mode === 'off') return state;
  if (which === 'start') return withStart(state, seasonStartsOn, { kg, source: 'typed' });
  return { ...state, latest: { kg, at: nowMs, source: 'typed' } };
}

/** The group's share, or null when the percent is not shared with it. */
export function shareOf(state: WeightState, groupId: string): Share | null {
  return state.shares[groupId] ?? null;
}

export function withShare(state: WeightState, groupId: string, share: Share): WeightState {
  if (state.mode === 'off') return state;
  return { ...state, shares: { ...state.shares, [groupId]: share } };
}

export function withoutShare(state: WeightState, groupId: string): WeightState {
  if (shareOf(state, groupId) === null) return state;
  const shares = Object.fromEntries(Object.entries(state.shares).filter(([id]) => id !== groupId));
  return { ...state, shares };
}

/** Only the shares of these groups (the person's groups now): a group left takes its share. */
export function withSharesOf(state: WeightState, groupIds: readonly string[]): WeightState {
  const gone = Object.keys(state.shares).filter((id) => !groupIds.includes(id));
  return gone.reduce(withoutShare, state);
}
