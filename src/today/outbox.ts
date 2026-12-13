// Dry answers given with no signal (C-08 out of date: "Answers send when you're back online"). An
// answer the server could not be reached for is kept on the phone, in the encrypted store, one a
// day (a later answer for the same day replaces it), and sent when Today next loads from the
// server: once, and never for a day the server says is closed. A day the latest Today shows as
// closed is dropped without sending; a 409 day_closed drops it too; either way the person is told.
// Only a failure to reach the server (or a server error) keeps it for the next try. Sending is
// single-flight: a second send while one runs joins it, so an answer is never sent twice at once.
// Leaving the session empties the store, the outbox with it (src/session/leave.ts). Pure over its
// store port; use-dry-answer.ts wires the app's.

import { z } from 'zod';

import { isApiError } from '../api/errors';
import type { KeyValueStorage } from '../storage/encrypted-storage';
import type { Waiting } from './dry-card';
import { DaySchema, DryAnswerSchema, type Today } from './schemas';

/** The store entry that holds the waiting answers. */
export const OUTBOX_STORAGE_KEY = 'fourteen.dry-answers-waiting';

const WaitingSchema = z.object({
  date: DaySchema,
  answer: DryAnswerSchema,
  givenAt: z.string().datetime({ offset: true }),
});
const OutboxSchema = z.array(WaitingSchema);

export type OutboxStore = Pick<KeyValueStorage, 'getItem' | 'setItem' | 'removeItem'>;

/** What became of a waiting answer: sent, dropped (closed or refused), or kept for the next try. */
export type Outcome = Readonly<{
  date: string;
  result: 'sent' | 'closed' | 'refused' | 'kept';
}>;

function parsed(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

/** The waiting answers; anything the store holds that is not one is read as none. */
export function readWaiting(store: OutboxStore): readonly Waiting[] {
  const text = store.getItem(OUTBOX_STORAGE_KEY);
  if (text === null) return [];
  const read = OutboxSchema.safeParse(parsed(text));
  return read.success ? read.data : [];
}

function write(store: OutboxStore, entries: readonly Waiting[]): void {
  if (entries.length === 0) store.removeItem(OUTBOX_STORAGE_KEY);
  else store.setItem(OUTBOX_STORAGE_KEY, JSON.stringify(entries));
}

/** Keeps an answer to send later; a later answer for the same day takes the earlier one's place. */
export function keepWaiting(store: OutboxStore, entry: Waiting): readonly Waiting[] {
  const entries = [...readWaiting(store).filter((each) => each.date !== entry.date), entry];
  write(store, entries);
  return entries;
}

/** Forgets the waiting answer for a day: sent, refused, or replaced by one the server took. */
export function dropWaiting(store: OutboxStore, date: string): readonly Waiting[] {
  const entries = readWaiting(store).filter((each) => each.date !== date);
  write(store, entries);
  return entries;
}

const drop = dropWaiting;

/** True when the server's latest Today still takes an answer for that date. */
export function stillOpen(today: Today, date: string): boolean {
  if (date >= today.date) return true;
  const yesterday = today.dry.yesterday;
  return yesterday !== null && yesterday.date === date && yesterday.open;
}

/** Answers the server will never take as sent: a bad request, no group, or a day it refuses. */
const REFUSED_STATUSES = new Set([400, 404, 409]);

/**
 * day_closed: closed. Any other refusal the same answer would get again (not_in_season,
 * not_doing_dry, no_group, a bad request): refused. Anything else (no signal, a server error, a
 * limit, a session to renew): kept for the next try.
 */
function outcomeOf(error: unknown): Outcome['result'] {
  if (!isApiError(error)) return 'kept';
  if (error.code === 'day_closed') return 'closed';
  return error.status !== undefined && REFUSED_STATUSES.has(error.status) ? 'refused' : 'kept';
}

export type Send = (entry: Waiting) => Promise<unknown>;

async function sendOne(store: OutboxStore, today: Today, entry: Waiting, send: Send) {
  if (!stillOpen(today, entry.date)) {
    drop(store, entry.date);
    return { date: entry.date, result: 'closed' } as const;
  }
  try {
    await send(entry);
    drop(store, entry.date);
    return { date: entry.date, result: 'sent' } as const;
  } catch (error) {
    const result = outcomeOf(error);
    if (result !== 'kept') drop(store, entry.date);
    return { date: entry.date, result };
  }
}

/** Sends every waiting answer in turn, against the server's latest Today. */
export async function sendWaiting(
  store: OutboxStore,
  today: Today,
  send: Send,
): Promise<readonly Outcome[]> {
  const outcomes: Outcome[] = [];
  for (const entry of readWaiting(store)) {
    outcomes.push(await sendOne(store, today, entry, send));
  }
  return outcomes;
}

/** One sender a store: a send asked for while one runs joins it, whoever asks. */
export function createOutboxSender(store: OutboxStore) {
  let running: Promise<readonly Outcome[]> | null = null;
  return (today: Today, send: Send): Promise<readonly Outcome[]> => {
    running ??= sendWaiting(store, today, send).finally(() => {
      running = null;
    });
    return running;
  };
}
