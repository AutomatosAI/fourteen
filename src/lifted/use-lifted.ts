// The kilos lifted wired to the phone (lifted.ts): one entry in the encrypted store, read by the
// player. Nothing here talks to the server or goes through TanStack Query, and nothing is logged.

import { keptEntry, useKept } from '../lib/use-kept';
import {
  LIFTED_STORAGE_KEY,
  LiftedSchema,
  NOTHING_LIFTED,
  withLifted,
  type Lifted,
} from './lifted';

export const liftedEntry = keptEntry(LIFTED_STORAGE_KEY, LiftedSchema, NOTHING_LIFTED);

export function useLifted(): Lifted {
  return useKept(liftedEntry);
}

export function keepLifted(name: string, kg: number, startedAt: number): void {
  liftedEntry.set(withLifted(liftedEntry.get(), name, kg, { now: Date.now(), startedAt }));
}
