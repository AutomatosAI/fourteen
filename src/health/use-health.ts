// Health wired to the app: the phone's store (native.ts, or native.android.ts on Android), what the
// phone remembers (memory.ts) and the workouts sent from Today. Each time Today loads fresh from
// the server and workouts are being read and a day takes a check-in (Today's checkInDays), the
// found ones are sent (sync.ts) against that answer, one run at a time within a session; one the
// server counted is shown (FoundSheet) and Today is read again. A run that ends after the person
// left (src/session/generation.ts) shows and refreshes nothing.

import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useApiClient } from '../app-state/session';
import { logger } from '../lib/logger';
import { liveNow } from '../session/generation';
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
import { createSyncGate, syncWorkouts, type Counted, type SyncResult } from './sync';
import type { HealthAvailability, HealthKind, HealthPort, ReadAsk } from './types';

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

/**
 * "Continue": the system's prompt for workouts (and weight when it is on). A prompt that was shown
 * is remembered as asked, allowed or not; one that could not show is not.
 */
export async function askHealth(weight: boolean): Promise<ReadAsk> {
  const live = liveNow();
  const answer = await healthPort.requestRead({ weight });
  if (answer === 'failed' || !live()) return answer;
  const memory = healthMemory.get();
  healthMemory.set({ ask: withAsked(memory.ask), off: false });
  return answer;
}

/**
 * Whether the store allows reading this kind now (Health Connect's granted permissions), asked
 * again each time the app comes back to the front; null while it is asked.
 */
export function useHealthAllowed(kind: HealthKind): boolean | null {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    const ask = () => {
      healthPort
        .canRead(kind)
        .then((answer) => live && setAllowed(answer))
        .catch(() => live && setAllowed(false));
    };
    ask();
    const listening = AppState.addEventListener('change', (state) => {
      if (state === 'active') ask();
    });
    return () => {
      live = false;
      listening.remove();
    };
  }, [kind]);
  return allowed;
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

const syncGate = createSyncGate<SyncResult>();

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
    if (today === undefined || !reading || today.checkInDays.length === 0) return;
    const live = liveNow();
    const run = syncGate.start(() =>
      syncWorkouts({
        port: healthPort,
        store: appStorage(),
        client: latest.current.client,
        nowMs: Date.now(),
        checkInDays: today.checkInDays,
        daysWithSession: daysWithSessionOf(today.week?.days ?? [], healthPort.source),
        live,
      }),
    );
    run
      ?.then((result) => {
        if (!live()) return;
        if (result.counted !== null) setCounted(result.counted);
        if (result.sent > 0) void latest.current.refresh();
      })
      .catch((error: unknown) => {
        logger.warn('[health] could not read or send workouts', classOf(error));
      });
  }, [freshAt]);
  const dismiss = useCallback(() => setCounted(null), []);
  return { counted, dismiss };
}

const classOf = (error: unknown) => (error instanceof Error ? error.name : typeof error);
