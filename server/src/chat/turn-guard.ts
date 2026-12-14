// The limits on a person's coach turns (docs/api.md, "Limits for coach turns"), and what the app is
// told when Automatos fails a call before anything was kept.
//
// - One turn at a time: a lease in the database, so it holds across servers; it runs out on its own
//   after TURN_LEASE_MS (the stream's three minutes, and the room's calls and the post before it).
// - CHAT_TURNS_PER_DAY counted turns in any 24 hours: one more is 429 limit_reached, with the wait
//   until the oldest of them is a day old. A refused turn is not counted. The pint button's turns
//   are neither counted nor stopped by it (routes/pint.ts).
// - No lease once the person's delete all has begun: 409 erase_in_progress, as the erase guard
//   answers (a request that passed the guard a moment before the mark).

import { AutomatosError, isBusy } from '../automatos/index.js';
import { tuningOf, type AppDeps } from '../deps.js';
import {
  automatosBusy,
  coachesUnavailable,
  eraseInProgress,
  forgetInProgress,
  turnInProgress,
  turnLimitReached,
} from '../http/failure.js';
import type { PersonId } from '../people/ids.js';
import { DAY_MS, type LeaseKind } from './coach-store.js';

export const TURN_LEASE_MS = 5 * 60_000;
export const FORGET_LEASE_MS = 2 * 60_000;
/** POST /v1/consent's one call to Automatos (10 seconds at most), with room to spare. */
export const CONSENT_LEASE_MS = 60_000;

/** A group post with no coach: its sync of the room and its post (each call 10 seconds at most). */
export const POST_MARK_MS = 2 * 60_000;

/** The wait a consent call is told to take while another consent call for the person runs. */
export const CONSENT_BUSY_SECONDS = 2;

const LEASE_MS: Readonly<Record<LeaseKind, number>> = { turn: TURN_LEASE_MS, forget: FORGET_LEASE_MS, consent: CONSENT_LEASE_MS };
/** The wait an Automatos "busy" answer is passed on with when it names none. */
export const DEFAULT_BUSY_SECONDS = 30;
const MS_PER_SECOND = 1000;

type GuardDeps = Pick<AppDeps, 'chat' | 'tuning'>;

/** 429 limit_reached when the person's turns for the last 24 hours are used up. */
export async function refuseOverLimit(deps: GuardDeps, personId: PersonId, at: Date): Promise<void> {
  const used = await deps.chat.coaches.turnsSince(personId, at);
  if (used.count < tuningOf(deps).turnsPerDay) return;
  const freeAt = (used.oldest?.getTime() ?? at.getTime()) + DAY_MS;
  throw turnLimitReached(Math.max(1, Math.ceil((freeAt - at.getTime()) / MS_PER_SECOND)));
}

/** The person's lease of `kind`, or null when another request holds it or their delete all has begun. */
export function takeLease(deps: GuardDeps, personId: PersonId, kind: LeaseKind, at: Date): Promise<string | null> {
  return deps.chat.coaches.takeLease(personId, kind, at, LEASE_MS[kind]);
}

/** Why a lease was not taken, as the app is told it. The mark is never taken back, so a read after
 * the refusal that finds it begun is the reason. */
async function leaseRefusal(deps: GuardDeps, personId: PersonId, kind: LeaseKind): Promise<unknown> {
  if (await deps.chat.coaches.erasing(personId)) return eraseInProgress();
  if (kind === 'turn') return turnInProgress();
  return kind === 'forget' ? forgetInProgress() : automatosBusy(CONSENT_BUSY_SECONDS);
}

/** The lease of `kind`, or 409 erase_in_progress, 409 turn_in_progress or forget_in_progress, or
 * (another consent call for the person still running) 503 automatos_busy. */
export async function leaseOrRefuse(deps: GuardDeps, personId: PersonId, kind: LeaseKind, at: Date): Promise<string> {
  const token = await takeLease(deps, personId, kind, at);
  if (token === null) throw await leaseRefusal(deps, personId, kind);
  return token;
}

/** A mark of this request in flight (others of the person's may run beside it), or 409
 * erase_in_progress once their delete all has begun. Delete all waits for it as for a lease. */
export async function markOrRefuse(deps: GuardDeps, personId: PersonId, at: Date): Promise<string> {
  const token = await deps.chat.coaches.markRequest(personId, at, POST_MARK_MS);
  if (token === null) throw eraseInProgress();
  return token;
}

/** What the app is told when a call to Automatos failed before anything was kept. */
export function failureOfAutomatos(error: unknown): unknown {
  if (isBusy(error)) return automatosBusy(error.retryAfterSeconds ?? DEFAULT_BUSY_SECONDS);
  return error instanceof AutomatosError ? coachesUnavailable() : error;
}
