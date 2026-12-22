// Workouts found in Health, sent once (C-13 Check-in found; US-107). Reads the store for the days
// still open, picks what qualifies (qualify.ts) and posts each with source "health", in order. The
// phone remembers every workout it has sent, and every one the person said was not a workout, in
// the encrypted store, so none is sent twice. One read from Health Connect says so (src/today/api.ts):
// the server keeps it from the coaches. What the server answers:
// - 201, the check-in kept: counted, and the screen shows it (the last one counted this run). So is a
//   200 with this check-in: it took the place of one typed by hand.
// - 200 with another check-in: the day already had one; remembered as sent, not an error.
// - 409 session_not_finished: not remembered; it goes again once it has ended.
// - Any other refusal (day_closed, not_in_season, a bad request): remembered, never sent again.
// - The server not reached, or failing: not remembered; the run stops and the next one tries.
// A store that cannot be read sends nothing, and nothing is read when no day takes a check-in now
// (Today's checkInDays empty) or the store says reading is not allowed. The window starts at the
// local midnight of the oldest open date. Work that resolves after the person has left
// (src/session/generation.ts) sends and remembers nothing more. Pure over its ports; use-health.ts
// wires the app's.

import { z } from 'zod';

import type { ApiClient } from '../api/client';
import { isApiError, type ApiError } from '../api/errors';
import { readKept, writeKept, type KeptStore } from '../lib/kept';
import { localMidnightOf } from '../lib/local-day';
import { currentGeneration, type Live } from '../session/generation';
import { checkInFromHealth } from '../today/api';
import { wasAdded } from '../today/check-in';
import type { CheckIn } from '../today/schemas';
import { sessionsToSend, type FoundSession } from './qualify';
import type { HealthPort } from './types';

/** The store entry that holds the workout ids already sent (or turned down). */
export const SENT_STORAGE_KEY = 'fourteen.health-sent';
/** How many ids the phone keeps: far more than two open days can hold. */
export const SENT_MOST = 200;

const SentSchema = z.array(z.string().min(1)).max(SENT_MOST);

export function readSent(store: KeptStore): ReadonlySet<string> {
  return new Set(readKept(store, SENT_STORAGE_KEY, SentSchema, []));
}

/** Remembers these ids too, newest last; the oldest go past SENT_MOST. */
export function rememberSent(store: KeptStore, ids: readonly string[]): void {
  const kept = [...readSent(store)].filter((id) => !ids.includes(id));
  writeKept(store, SENT_STORAGE_KEY, [...kept, ...ids].slice(-SENT_MOST));
}

export type SyncInput = Readonly<{
  port: HealthPort;
  store: KeptStore;
  client: ApiClient;
  nowMs: number;
  /** Today's checkInDays: the dates a check-in is taken for right now, oldest first. */
  checkInDays: readonly string[];
  daysWithSession: ReadonlySet<string>;
  /** false once the person has left (src/session/generation.ts): nothing more is sent or kept. */
  live: Live;
}>;

/** A check-in this run counted, with the workout it came from. */
export type Counted = Readonly<{ workoutId: string; checkIn: CheckIn }>;

export type SyncResult = Readonly<{ counted: Counted | null; sent: number }>;

type Step = Readonly<{ remember: boolean; counted: Counted | null; stop: boolean }>;

async function sendOne(input: SyncInput, session: FoundSession): Promise<Step> {
  try {
    const kept = await checkInFromHealth(input.client, session, input.port.source);
    const counted = wasAdded(session, kept, 'health')
      ? { workoutId: session.workoutId, checkIn: kept }
      : null;
    return { remember: true, counted, stop: false };
  } catch (error) {
    if (!isRefusal(error)) return { remember: false, counted: null, stop: true };
    const later = error.code === 'session_not_finished';
    return { remember: !later, counted: null, stop: false };
  }
}

const CLIENT_ERROR_FIRST = 400;
const SERVER_ERROR_FIRST = 500;

/** The server answered and said no (a 4xx other than a sign-in or a limit): a final answer. */
function isRefusal(error: unknown): error is ApiError {
  if (!isApiError(error) || error.status === undefined) return false;
  if (error.kind === 'auth' || error.kind === 'limit') return false;
  return error.status >= CLIENT_ERROR_FIRST && error.status < SERVER_ERROR_FIRST;
}

const NOTHING: SyncResult = Object.freeze({ counted: null, sent: 0 });

/** The workouts to send, or none when no day is open, reading is not allowed or the person left. */
async function found(input: SyncInput): Promise<readonly FoundSession[]> {
  const oldest = input.checkInDays[0];
  if (oldest === undefined) return [];
  if (!(await input.port.canRead('workouts')) || !input.live()) return [];
  const from = new Date(localMidnightOf(oldest));
  const workouts = await input.port.workouts(from, new Date(input.nowMs));
  if (!input.live()) return [];
  return sessionsToSend({ ...input, workouts, sent: readSent(input.store) });
}

/** Reads, picks and sends; what it counted and how many it sent. */
export async function syncWorkouts(input: SyncInput): Promise<SyncResult> {
  const sessions = await found(input);
  let result = NOTHING;
  for (const session of sessions) {
    if (!input.live()) break;
    const step = await sendOne(input, session);
    if (step.stop || !input.live()) break;
    if (step.remember) rememberSent(input.store, [session.workoutId]);
    result = { counted: step.counted ?? result.counted, sent: result.sent + 1 };
  }
  return result;
}

/**
 * One sync at a time within a session: a start while one runs for the same generation is refused
 * (null). A run still going from before a leave does not hold up the next person's, and its end
 * does not free the gate for a run started after it.
 */
export function createSyncGate<T>() {
  let running: Readonly<{ generation: number; run: Promise<T> }> | null = null;
  return Object.freeze({
    start(work: () => Promise<T>): Promise<T> | null {
      const generation = currentGeneration();
      if (running !== null && running.generation === generation) return null;
      const run = work().finally(() => {
        if (running?.run === run) running = null;
      });
      running = { generation, run };
      return run;
    },
  });
}
