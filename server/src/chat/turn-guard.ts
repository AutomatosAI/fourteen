// The limits on a person's coach turns (docs/api.md, "Limits for coach turns"), and what the app is
// told when Automatos fails a call before anything was kept.
//
// - One turn at a time: a lease in the database, so it holds across servers; it runs out on its own
//   after TURN_LEASE_MS (the stream's three minutes, and the room's calls and the post before it).
// - CHAT_TURNS_PER_DAY counted turns in any 24 hours: one more is 429 limit_reached, with the wait
//   until the oldest of them is a day old. A refused turn is not counted. The pint button's turns
//   are neither counted nor stopped by it (routes/pint.ts).

import { AutomatosError, isBusy } from '../automatos/index.js';
import { tuningOf, type AppDeps } from '../deps.js';
import { automatosBusy, coachesUnavailable, forgetInProgress, turnInProgress, turnLimitReached } from '../http/failure.js';
import type { PersonId } from '../people/ids.js';
import { DAY_MS, type LeaseKind } from './coach-store.js';

export const TURN_LEASE_MS = 5 * 60_000;
export const FORGET_LEASE_MS = 2 * 60_000;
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

/** The person's lease of `kind`, or null when another request holds it. */
export function takeLease(deps: GuardDeps, personId: PersonId, kind: LeaseKind, at: Date): Promise<string | null> {
  return deps.chat.coaches.takeLease(personId, kind, at, kind === 'turn' ? TURN_LEASE_MS : FORGET_LEASE_MS);
}

/** The lease of `kind`, or 409 (turn_in_progress or forget_in_progress). */
export async function leaseOrRefuse(deps: GuardDeps, personId: PersonId, kind: LeaseKind, at: Date): Promise<string> {
  const token = await takeLease(deps, personId, kind, at);
  if (token === null) throw kind === 'turn' ? turnInProgress() : forgetInProgress();
  return token;
}

/** What the app is told when a call to Automatos failed before anything was kept. */
export function failureOfAutomatos(error: unknown): unknown {
  if (isBusy(error)) return automatosBusy(error.retryAfterSeconds ?? DEFAULT_BUSY_SECONDS);
  return error instanceof AutomatosError ? coachesUnavailable() : error;
}
