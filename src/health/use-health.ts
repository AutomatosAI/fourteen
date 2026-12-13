// Health wired to the app: the phone's store (native.ts, or native.android.ts on Android), what the
// phone remembers (memory.ts) and the workouts sent from Today. Each time Today loads fresh from
// the server and workouts are being read, the found ones are sent (sync.ts) against that answer,
// once at a time; one the server counted is shown (FoundSheet) and Today is read again.

import { useCallback, useEffect, useRef, useState } from 'react';

import { useApiClient } from '../app-state/session';
import { logger } from '../lib/logger';
import { keptEntry, useKept } from '../lib/use-kept';
import { appStorage } from '../storage/mmkv';
import type { Today } from '../today/schemas';
import { useRefreshDays } from '../today/use-today';
import { withAsked, withDecline } from '../lib/ask-policy';
import {
  HEALTH_FIRST,
  HEALTH_STORAGE_KEY,
  HealthMemorySchema,
  isReading,
  type HealthMemory,
} from './memory';
import { healthPort } from './native';
import { daysWithSessionOf } from './qualify';
import { syncWorkouts, type Counted } from './sync';
import type { HealthAvailability, HealthPort } from './types';

export const healthMemory = keptEntry(HEALTH_STORAGE_KEY, HealthMemorySchema, HEALTH_FIRST);

export function useHealthMemory(): HealthMemory {
  return useKept(healthMemory);
}

export function useHealthPort(): HealthPort {
  return healthPort;
}

/** Whether the store can be read here; null while the phone is asked. */
export function useHealthAvailability(): HealthAvailability | null {
  const [found, setFound] = useState<HealthAvailability | null>(null);
  useEffect(() => {
    let live = true;
    healthPort
      .availability()
      .then((answer) => live && setFound(answer))
      .catch(() => live && setFound('unsupported'));
    return () => {
      live = false;
    };
  }, []);
  return found;
}

/** "Continue": the system's prompt for workouts (and weight when it is on); false if it failed. */
export async function askHealth(weight: boolean): Promise<boolean> {
  const shown = await healthPort.requestRead({ weight });
  const memory = healthMemory.get();
  if (shown) healthMemory.set({ ask: withAsked(memory.ask), off: false });
  return shown;
}

/** "Not now", dated now. */
export function declineHealth(now: number): void {
  const memory = healthMemory.get();
  healthMemory.set({ ...memory, ask: withDecline(memory.ask, now) });
}

/** Settings' switch: reading on (asking first if it never was) or off. */
export function setHealthReading(on: boolean): void {
  healthMemory.set({ ...healthMemory.get(), off: !on });
}

let running: Promise<unknown> | null = null;

/** The workouts sent against Today's fresh answer; the one counted, until it is put away. */
export function useWorkoutSync(fresh: Today | undefined, freshAt: number) {
  const client = useApiClient();
  const refresh = useRefreshDays();
  const memory = useHealthMemory();
  const [counted, setCounted] = useState<Counted | null>(null);
  const latest = useRef({ fresh, client, refresh, reading: isReading(memory) });
  latest.current = { fresh, client, refresh, reading: isReading(memory) };
  useEffect(() => {
    const { fresh: today, reading } = latest.current;
    if (today === undefined || !reading || running !== null) return;
    if (today.season.state !== 'running') return;
    running = syncWorkouts({
      port: healthPort,
      store: appStorage(),
      client: latest.current.client,
      nowMs: Date.now(),
      yesterdayOpen: today.dry.yesterday?.open ?? false,
      daysWithSession: daysWithSessionOf(today.week?.days ?? []),
    })
      .then((result) => {
        if (result.counted !== null) setCounted(result.counted);
        if (result.sent > 0) void latest.current.refresh();
      })
      .catch((error: unknown) => {
        logger.warn('[health] could not read or send workouts', classOf(error));
      })
      .finally(() => {
        running = null;
      });
  }, [freshAt]);
  const dismiss = useCallback(() => setCounted(null), []);
  return { counted, dismiss };
}

const classOf = (error: unknown) => (error instanceof Error ? error.name : typeof error);
