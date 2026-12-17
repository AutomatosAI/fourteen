// The kilos lifted wired to the phone (lifted.ts): one entry in the encrypted store, read by the
// player. Nothing here talks to the server or goes through TanStack Query, and nothing is logged.

import { keptEntry, useKept } from '../lib/use-kept';
import {
  LIFTED_STORAGE_KEY,
  LiftedSchema,
  NOTHING_LIFTED,
  withEveryRep,
  withLifted,
  type Lifted,
  type MoveResult,
} from './lifted';

export const liftedEntry = keptEntry(LIFTED_STORAGE_KEY, LiftedSchema, NOTHING_LIFTED);

export function useLifted(): Lifted {
  return useKept(liftedEntry);
}

export function keepLifted(name: string, kg: number, startedAt: number): void {
  liftedEntry.set(withLifted(liftedEntry.get(), name, kg, { now: Date.now(), startedAt }));
}

/** The workout ended: whether every rep of each move was done, kept beside its kilos. */
export function keepEveryRep(results: readonly MoveResult[], startedAt: number): void {
  const was = liftedEntry.get();
  const next = withEveryRep(was, results, startedAt);
  if (next !== was) liftedEntry.set(next);
}
