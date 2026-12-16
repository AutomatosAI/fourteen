// The way-out card's memory on the phone (PRD-003 US-306): one entry in the encrypted store, bound
// to the signed-in person as a thread is (src/coaches/thread.ts), read through zod; another
// person's, or one that cannot be read, reads as none. Leaving (sign out, an ended session, delete
// all) empties the store (src/session/leave.ts), so it goes with them. Nothing about the card is
// ever sent or logged: a store that will not read or write answers as none or false, and the
// caller keeps the memory for this launch instead. Pure over the store port.

import { z } from 'zod';

import type { KeptStore } from '../lib/kept';
import { NO_MEMORY, type CardMemory } from './decide';

export const CARD_KEY = 'fourteen.thread-card';

const At = z.string().datetime({ offset: true });

const MemorySchema = z.object({
  owner: z.string().min(1),
  offerShownAt: At.nullable(),
  offerRestsUntil: At.nullable(),
  drawn: z
    .object({ under: At, kind: z.enum(['stepBack', 'offer']), closed: z.boolean() })
    .nullable(),
});

function parsed(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

/** The person's card memory; none when absent, unreadable or someone else's. */
export function readCardMemory(store: KeptStore, personId: string): CardMemory {
  let text: string | null;
  try {
    text = store.getItem(CARD_KEY);
  } catch {
    return NO_MEMORY;
  }
  const read = text === null ? null : MemorySchema.safeParse(parsed(text));
  if (read?.success !== true || read.data.owner !== personId) return NO_MEMORY;
  const { offerShownAt, offerRestsUntil, drawn } = read.data;
  return { offerShownAt, offerRestsUntil, drawn };
}

/** Keeps the person's card memory; false when the store refused it. */
export function writeCardMemory(store: KeptStore, personId: string, memory: CardMemory): boolean {
  try {
    store.setItem(CARD_KEY, JSON.stringify({ owner: personId, ...memory }));
    return true;
  } catch {
    return false;
  }
}
