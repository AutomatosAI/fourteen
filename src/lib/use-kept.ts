// One phone entry (kept.ts) as React state that every screen shares: a change made on one screen
// (Settings, Me, Your targets) is seen at once on the others. The value lives in the encrypted
// store (appStorage) and is read from it each time, so an entry the leaving cleared
// (src/session/leave.ts) reads as its fallback at once; the parsed value is reused while the stored
// text is unchanged, as React asks of a snapshot. Tests never import this file (it opens the native
// store): they test kept.ts and the pure rules beside it.

import { useSyncExternalStore } from 'react';
import type { z } from 'zod';

import { appStorage } from '../storage/mmkv';
import { readKept, writeKept } from './kept';

export type KeptEntry<T> = Readonly<{
  get: () => T;
  set: (next: T) => void;
  subscribe: (listener: () => void) => () => void;
}>;

function storedText(key: string): string | null {
  try {
    return appStorage().getItem(key);
  } catch {
    return null;
  }
}

/** An entry by its key; every set tells each screen that reads it. */
export function keptEntry<T>(
  key: string,
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
  fallback: T,
): KeptEntry<T> {
  let seen: Readonly<{ text: string | null; value: T }> | null = null;
  const listeners = new Set<() => void>();
  const get = () => {
    const text = storedText(key);
    if (seen === null || seen.text !== text) {
      seen = { text, value: readKept(appStorage(), key, schema, fallback) };
    }
    return seen.value;
  };
  const set = (next: T) => {
    writeKept(appStorage(), key, next);
    listeners.forEach((listener) => listener());
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  return Object.freeze({ get, set, subscribe });
}

export function useKept<T>(entry: KeptEntry<T>): T {
  return useSyncExternalStore(entry.subscribe, entry.get, entry.get);
}
