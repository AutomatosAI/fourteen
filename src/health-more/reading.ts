// What a card shows for one kind (US-210), decided from what the phone knows: never asked (the plain
// explanation and its button), being read, not allowed by the store (Health Connect says so; Apple
// Health never does), nothing found, or the figures. Denied and nothing found are calm states, not
// errors. Pure.

import type { MoreKind } from '../health/types';
import { hasAsked, type MoreMemory } from './memory';
import type { Found } from './read';

export type Reading =
  | Readonly<{ state: 'ask' }>
  | Readonly<{ state: 'reading' }>
  | Readonly<{ state: 'refused' }>
  | Readonly<{ state: 'none' }>
  | Readonly<{ state: 'found'; found: Found }>;

export const ASK: Reading = Object.freeze({ state: 'ask' });
export const READING: Reading = Object.freeze({ state: 'reading' });

/** A kind's state once its read has ended. */
export function readingOf(allowed: boolean, found: Found | null): Reading {
  if (!allowed) return { state: 'refused' };
  return found === null ? { state: 'none' } : { state: 'found', found };
}

/** Before a read: the explanation for a kind never asked, else "Reading…". */
export function startingOf(memory: MoreMemory, kind: MoreKind): Reading {
  return hasAsked(memory, kind) ? READING : ASK;
}

/** Whether any of these kinds has figures to set side by side. */
export function hasFound(readings: readonly Reading[]): boolean {
  return readings.some((reading) => reading.state === 'found');
}
