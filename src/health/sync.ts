// Workouts found in Health, sent once (C-13 Check-in found; US-107). Reads the store for the days
// still open, picks what qualifies (qualify.ts) and posts each with source "health", in order. The
// phone remembers every workout it has sent, and every one the person said was not a workout, in
// the encrypted store, so none is sent twice. What the server answers:
// - 201, the check-in kept: counted, and the screen shows it (the last one counted this run).
// - 200 with another check-in: the day already had one; remembered as sent, not an error.
// - 409 session_not_finished: not remembered; it goes again once it has ended.
// - Any other refusal (day_closed, not_in_season, a bad request): remembered, never sent again.
// - The server not reached, or failing: not remembered; the run stops and the next one tries.
// A store that cannot be read sends nothing. Pure over its ports; use-health.ts wires the app's.

import { z } from 'zod';

import type { ApiClient } from '../api/client';
import { isApiError, type ApiError } from '../api/errors';
import { readKept, writeKept, type KeptStore } from '../lib/kept';
import { checkInFromHealth } from '../today/api';
import { startOfLocalDay, wasAdded } from '../today/check-in';
import type { CheckIn } from '../today/schemas';
import { sessionsToSend, type FoundSession } from './qualify';
import type { HealthPort } from './types';

/** The store entry that holds the workout ids already sent (or turned down). */
export const SENT_STORAGE_KEY = 'fourteen.health-sent';
/** How many ids the phone keeps: far more than two open days can hold. */
export const SENT_MOST = 200;
const DAY_MS = 24 * 60 * 60 * 1000;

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
  yesterdayOpen: boolean;
  daysWithSession: ReadonlySet<string>;
}>;

/** A check-in this run counted, with the workout it came from. */
export type Counted = Readonly<{ workoutId: string; checkIn: CheckIn }>;

export type SyncResult = Readonly<{ counted: Counted | null; sent: number }>;

type Step = Readonly<{ remember: boolean; counted: Counted | null; stop: boolean }>;

async function sendOne(client: ApiClient, session: FoundSession): Promise<Step> {
  try {
    const kept = await checkInFromHealth(client, session);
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

/** Reads, picks and sends; what it counted and how many it sent. */
export async function syncWorkouts(input: SyncInput): Promise<SyncResult> {
  const from = new Date(startOfLocalDay(input.nowMs) - DAY_MS);
  const workouts = await input.port.workouts(from, new Date(input.nowMs));
  const sessions = sessionsToSend({ ...input, workouts, sent: readSent(input.store) });
  let counted: Counted | null = null;
  let sent = 0;
  for (const session of sessions) {
    const step = await sendOne(input.client, session);
    if (step.stop) break;
    if (step.remember) rememberSent(input.store, [session.workoutId]);
    if (step.counted !== null) counted = step.counted;
    sent += 1;
  }
  return { counted, sent };
}
