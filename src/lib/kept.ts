// What the phone keeps for itself in the encrypted store (src/storage/mmkv.ts appStorage): one
// JSON entry by its key, read through a zod schema. Anything the entry holds that the schema does
// not take, and a store that cannot be read, reads as the fallback; a write that fails is answered
// false, so the caller keeps the value in memory for this launch. Nothing here is logged but the
// key (never the value). Leaving the session empties the store (src/session/leave.ts). Pure over
// its store port.

import type { z } from 'zod';

import type { KeyValueStorage } from '../storage/encrypted-storage';
import { logger } from './logger';

export type KeptStore = Pick<KeyValueStorage, 'getItem' | 'setItem' | 'removeItem'>;

function parsed(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

/** A schema that reads what was stored (any JSON: an older shape may be read into the new one). */
export type KeptSchema<T> = z.ZodType<T, z.ZodTypeDef, unknown>;

/** The entry, read through the schema; the fallback when it is missing, unreadable or wrong. */
export function readKept<T>(store: KeptStore, key: string, schema: KeptSchema<T>, fallback: T): T {
  try {
    const text = store.getItem(key);
    if (text === null) return fallback;
    const read = schema.safeParse(parsed(text));
    return read.success ? read.data : fallback;
  } catch {
    logger.warn('[kept] could not read a phone entry', key);
    return fallback;
  }
}

/** Writes the entry; false when the store refused it. */
export function writeKept(store: KeptStore, key: string, value: unknown): boolean {
  try {
    store.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    logger.warn('[kept] could not keep a phone entry', key);
    return false;
  }
}

/** Removes the entry; false when the store refused it. */
export function dropKept(store: KeptStore, key: string): boolean {
  try {
    store.removeItem(key);
    return true;
  } catch {
    logger.warn('[kept] could not remove a phone entry', key);
    return false;
  }
}
