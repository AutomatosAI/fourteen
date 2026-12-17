// More from Health wired to the phone (US-210): the asks remembered in the encrypted store
// (memory.ts), each kind's system prompt shown only after the person said yes in the app's words,
// and each asked kind read from the store (read.ts) when a card opens and each time the app comes
// back to the front. The figures are held in the screen's state only: nothing here talks to the
// server, goes through TanStack Query or is logged but a failure's class. A read that ends after
// the person left (src/session/generation.ts) shows nothing.

import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { healthPort } from '../health/native';
import type { HealthAvailability, MoreKind, ReadAsk } from '../health/types';
import { useHealthAvailability } from '../health/use-health';
import { localDateOf } from '../lib/local-day';
import { keptEntry, useKept } from '../lib/use-kept';
import { liveNow } from '../session/generation';
import {
  HEALTH_MORE_STORAGE_KEY,
  MORE_FIRST,
  MORE_KINDS,
  MoreMemorySchema,
  begunStartOf,
  hasAsked,
  withAsked,
  withBegun,
  type SeasonSeen,
} from './memory';
import { readKind } from './read';
import { readingOf, startingOf, type Reading } from './reading';

export const moreMemory = keptEntry(HEALTH_MORE_STORAGE_KEY, MoreMemorySchema, MORE_FIRST);

/**
 * The person said yes to this kind in the app's own words: the system's prompt for it alone. A
 * prompt that was shown is remembered; one that could not show is not.
 */
export async function askKind(kind: MoreKind): Promise<ReadAsk> {
  const live = liveNow();
  const answer = await healthPort.requestKind(kind);
  if (answer === 'failed' || !live()) return answer;
  moreMemory.set(withAsked(moreMemory.get(), kind));
  return answer;
}

/**
 * The first day "Since you stopped" counts from (memory.ts): the current season's once it has
 * begun, else the latest one this phone saw begun. Remembered on the phone only.
 */
export function useBegunStart(season: SeasonSeen | null): string | null {
  const memory = useKept(moreMemory);
  const state = season?.state ?? null;
  const startsOn = season?.startsOn ?? null;
  useEffect(() => {
    if (state === null || startsOn === null) return;
    const kept = moreMemory.get();
    const next = withBegun(kept, { state, startsOn });
    if (next !== kept) moreMemory.set(next);
  }, [state, startsOn]);
  return begunStartOf(season, memory);
}

/** Whether the store can be read on this phone; null while it is asked. */
export function useMoreAvailable(): HealthAvailability | null {
  return useHealthAvailability();
}

/** A tick that moves each time the app comes back to the front, so what is shown is read again. */
function useForegroundTick(): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const listening = AppState.addEventListener('change', (state) => {
      if (state === 'active') setTick((count) => count + 1);
    });
    return () => listening.remove();
  }, []);
  return tick;
}

async function readOne(kind: MoreKind, startsOn: string | null, wide: boolean): Promise<Reading> {
  const allowed = await healthPort.canRead(kind).catch(() => false);
  const found = allowed
    ? await readKind(kind, {
        port: healthPort,
        today: localDateOf(new Date()),
        nowMs: Date.now(),
        startsOn,
        wide,
        live: liveNow(),
      })
    : null;
  return readingOf(allowed, found);
}

/**
 * What to show for each kind: the ask for one never asked, else its figures once read. `wide` reads
 * a month of days; what was read before it stays on screen until it has.
 */
export function useMoreReadings(
  kinds: readonly MoreKind[],
  startsOn: string | null,
  wide = false,
): Readonly<Partial<Record<MoreKind, Reading>>> {
  const memory = useKept(moreMemory);
  const tick = useForegroundTick();
  const [read, setRead] = useState<Readonly<Partial<Record<MoreKind, Reading>>>>({});
  const asked = kinds.filter((kind) => hasAsked(memory, kind)).join(',');
  useEffect(() => {
    let mounted = true;
    const live = liveNow();
    const wanted = MORE_KINDS.filter((kind) => asked.split(',').includes(kind));
    for (const kind of wanted) {
      void readOne(kind, startsOn, wide).then((reading) => {
        if (mounted && live()) setRead((before) => ({ ...before, [kind]: reading }));
      });
    }
    return () => {
      mounted = false;
    };
  }, [asked, startsOn, tick, wide]);
  return Object.fromEntries(kinds.map((kind) => [kind, read[kind] ?? startingOf(memory, kind)]));
}
