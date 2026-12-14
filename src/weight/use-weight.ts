// Weight wired to the phone (weight.ts): the one entry in the encrypted store, shared by Your
// targets and Me. With "Only me" and Health being read, the season's readings come from Health each
// time a screen that shows weight opens (and the store is asked for weight first, once, when weight
// is switched on). Nothing here talks to the server or goes through TanStack Query, and nothing is
// logged but a failure's class.

import { useEffect } from 'react';

import { healthMemory, useHealthMemory } from '../health/use-health';
import { isReading } from '../health/memory';
import { healthPort } from '../health/native';
import { keptEntry, useKept } from '../lib/use-kept';
import { liveNow } from '../session/generation';
import { readWeightFromHealth } from './read-health';
import {
  WEIGHT_OFF,
  WEIGHT_STORAGE_KEY,
  WeightStateSchema,
  forSeason,
  withMode,
  withTyped,
  type WeightMode,
  type WeightState,
} from './weight';

export const weightEntry = keptEntry(WEIGHT_STORAGE_KEY, WeightStateSchema, WEIGHT_OFF);

/** "Off" or "Only me"; switching weight on asks Health for weight when Health is being read. */
export async function setWeightMode(mode: WeightMode): Promise<void> {
  weightEntry.set(withMode(weightEntry.get(), mode));
  if (mode === 'only_me' && isReading(healthMemory.get())) {
    await healthPort.requestRead({ weight: true }).catch(() => 'failed' as const);
  }
}

export function typeWeight(which: 'start' | 'latest', kg: number): void {
  weightEntry.set(withTyped(weightEntry.get(), which, kg, Date.now()));
}

function readFromHealth(seasonStartsOn: string): Promise<void> {
  return readWeightFromHealth({
    port: healthPort,
    entry: weightEntry,
    seasonStartsOn,
    nowMs: Date.now(),
    live: liveNow(),
  });
}

/** The weight as kept, for the season; read from Health when it can be. */
export function useWeight(seasonStartsOn: string | null): WeightState {
  const state = useKept(weightEntry);
  const reading = isReading(useHealthMemory());
  const on = state.mode === 'only_me';
  useEffect(() => {
    if (!on || seasonStartsOn === null) return;
    const kept = weightEntry.get();
    const next = forSeason(kept, seasonStartsOn);
    if (next !== kept) weightEntry.set(next);
    if (reading) void readFromHealth(seasonStartsOn);
  }, [on, reading, seasonStartsOn]);
  return state;
}
