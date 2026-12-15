// The workout under way, kept on this phone (PRD-002 US-204): one entry in the encrypted store, so
// closing the app in the middle and opening it again carries on at the same move. Cleared when the
// finish is dealt with, and by leaving (sign-out, an ended session, delete all: src/session/leave.ts
// empties every entry but the phone's look). A workout left alone too long reads as none
// (player.ts isStale). Never sent, never in the query cache or a log line. Pure over the store
// port.

import { dropKept, readKept, writeKept, type KeptStore } from '../lib/kept';
import { isStale, PlayerSchema, type Player } from './player';

export const PLAYER_STORAGE_KEY = 'fourteen.workout';

const KeptPlayerSchema = PlayerSchema.nullable();

/** The workout under way; null when none is, or it was left too long. */
export function readPlayer(store: KeptStore, now: number): Player | null {
  const kept = readKept(store, PLAYER_STORAGE_KEY, KeptPlayerSchema, null);
  return kept === null || isStale(kept, now) ? null : kept;
}

export function writePlayer(store: KeptStore, player: Player): boolean {
  return writeKept(store, PLAYER_STORAGE_KEY, player);
}

export function clearPlayer(store: KeptStore): boolean {
  return dropKept(store, PLAYER_STORAGE_KEY);
}
