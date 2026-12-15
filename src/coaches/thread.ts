// A private thread as the phone keeps it (US-113; docs/api.md: there is no history route, so the
// phone keeps each thread). One entry in the encrypted store for each coach, holding whose thread it
// is (the signed-in person, AuthSession.ownerId, as the persisted cache is bound; the id stays in
// the value, never in the key a log line may name): another person's
// thread reads as empty and is replaced. Capped at
// THREAD_MOST entries (the oldest go first). What is kept: the person's messages (with the id, words
// and size of a picture sent to Chef, US-209: never its bytes, which stay on the server), the pint button's
// fixed line, and each coach reply as it was screened (src/safety/screen.ts) and as far as it
// arrived, marked when it failed or was cut off; a reply held back is never kept. Leaving empties
// the store (src/session/leave.ts), and nothing else clears a thread. A thread never goes into the
// query cache, a log line or an error report. Pure over the store port.

import { z } from 'zod';

import { readKept, writeKept, type KeptStore } from '../lib/kept';
import { KeptPhotoSchema } from '../photos/schemas';
import type { Coach } from './coaches';
import { REPLY_MOST, type Reply } from './reply';

/** How many entries a thread keeps: months of one-to-one coaching. */
export const THREAD_MOST = 200;
/** The most a person's message holds (docs/api.md: 1 to 2,000 characters). */
export const TURN_MOST = 2_000;
const KEY_PREFIX = 'fourteen.thread';

const At = z.string().datetime({ offset: true });

export const ThreadEntrySchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('person'),
    text: z.string().min(1).max(TURN_MOST),
    at: At,
    /** A picture sent with the message (Chef, US-209); absent from a thread kept before photos. */
    photo: KeptPhotoSchema.optional(),
  }),
  z.object({
    kind: z.literal('coach'),
    text: z.string().max(REPLY_MOST),
    at: At,
    end: z.enum(['done', 'failed', 'cut']),
    replyId: z.string().nullable(),
  }),
  /** The pint button's line: "You tapped “Thinking about a drink?”". */
  z.object({ kind: z.literal('tapped'), at: At }),
]);
export type ThreadEntry = z.infer<typeof ThreadEntrySchema>;

const ThreadSchema = z.object({
  owner: z.string().min(1),
  entries: z.array(ThreadEntrySchema).max(THREAD_MOST),
});
const NO_THREAD = Object.freeze({ owner: '', entries: [] });

/** The store entry for a thread with one coach. */
export function threadKey(coach: Coach): string {
  return `${KEY_PREFIX}.${coach}`;
}

/** The person's thread with the coach; empty when none is kept, or it is someone else's. */
export function readThread(
  store: KeptStore,
  personId: string,
  coach: Coach,
): readonly ThreadEntry[] {
  const kept = readKept(store, threadKey(coach), ThreadSchema, NO_THREAD);
  return kept.owner === personId ? kept.entries : [];
}

/** Adds entries at the end; the oldest go past THREAD_MOST. Answers the thread as kept. */
export function appendThread(
  store: KeptStore,
  personId: string,
  coach: Coach,
  entries: readonly ThreadEntry[],
): readonly ThreadEntry[] {
  const next = [...readThread(store, personId, coach), ...entries].slice(-THREAD_MOST);
  writeKept(store, threadKey(coach), { owner: personId, entries: next });
  return next;
}

/** A finished reply as the thread keeps it; null for one held back (never kept). */
export function entryOfReply(reply: Reply, at: string): ThreadEntry | null {
  if (reply.screened.held || reply.state === 'streaming') return null;
  return {
    kind: 'coach',
    text: reply.screened.shown,
    at,
    end: reply.state,
    replyId: reply.replyId,
  };
}
