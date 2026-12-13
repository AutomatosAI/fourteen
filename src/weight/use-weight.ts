// Weight wired to the phone (weight.ts): the one entry in the encrypted store, shared by Your
// targets and Me. With "Only me" and Health being read, the season's readings come from Health each
// time a screen that shows weight opens (and the store is asked for weight first, once, when weight
// is switched on). Nothing here talks to the server or goes through TanStack Query, and nothing is
// logged but a failure's class.

import { useEffect } from 'react';

import { healthMemory, useHealthMemory } from '../health/use-health';
import { isReading } from '../health/memory';
import { healthPort } from '../health/native';
import { logger } from '../lib/logger';
import { keptEntry, useKept } from '../lib/use-kept';
import {
  WEIGHT_OFF,
  WEIGHT_STORAGE_KEY,
  WeightStateSchema,
  forSeason,
  withMode,
  withReadings,
  withTyped,
  type WeightMode,
  type WeightState,
} from './weight';

const DAY_MS = 24 * 60 * 60 * 1000;
const LOOKBACK_MS = 14 * DAY_MS;

export const weightEntry = keptEntry(WEIGHT_STORAGE_KEY, WeightStateSchema, WEIGHT_OFF);

const classOf = (error: unknown) => (error instanceof Error ? error.name : typeof error);

/** "Off" or "Only me"; switching weight on asks Health for weight when Health is being read. */
export async function setWeightMode(mode: WeightMode): Promise<void> {
  weightEntry.set(withMode(weightEntry.get(), mode));
  if (mode === 'only_me' && isReading(healthMemory.get())) {
    await healthPort.requestRead({ weight: true }).catch(() => false);
  }
}

export function typeWeight(which: 'start' | 'latest', kg: number): void {
  weightEntry.set(withTyped(weightEntry.get(), which, kg, Date.now()));
}

async function readFromHealth(seasonStartsOn: string): Promise<void> {
  const seasonStart = new Date(`${seasonStartsOn}T00:00:00`);
  try {
    const readings = await healthPort.weights(
      new Date(seasonStart.getTime() - LOOKBACK_MS),
      new Date(),
    );
    weightEntry.set(withReadings(weightEntry.get(), readings, seasonStart));
  } catch (error) {
    logger.warn('[weight] could not read from Health', classOf(error));
  }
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
