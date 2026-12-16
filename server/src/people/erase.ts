// Delete all my data (docs/api.md, "Delete all my data"): the steps after the mark, in order, each
// one skipped when an earlier run finished it, and each failure stopping the run there, nothing
// after it having run:
// 1. (the mark, by the caller: erase-store.ts `begin`, or the job's `claim`)
// 2. Automatos erases the end user (a 404, no consent record, counts as done), never while one of
//    the person's leases is held: a turn, a forget-all or a consent call that passed the erase
//    guard just before the mark could still write in Automatos after the erase. No lease is taken
//    once the mark is set (chat/coach-store.ts), so once none is held none can be: the step throws
//    LeaseHeld (503 automatos_busy to the app) and the same call, or the job, carries on later;
// 3. Clerk deletes the user (a 404 counts as done);
// 4. every membership ends as leaving ends it, one group at a time in group id order (each gets a
//    new owner, or goes, with its room), then the person's row and everything that hangs off it
//    (erase-store.ts `removePerson`), which refuses while any membership is still current: a crash
//    between two groups, or a join that raced the erase, leaves the next run to end the rest.
// The claim is given back whatever happens, so the same call, or the job, carries on from there.
//
// The job finishes an erase the phone can no longer call (the Clerk step done) and any left
// unfinished for ERASE_FINISH_AFTER_MS.

import type { AppDeps } from '../deps.js';
import { endMembership, type EndDeps } from '../groups/end-membership.js';
import { errorKindOf } from '../logger.js';
import type { EraseState } from './erase-store.js';
import type { PersonId } from './ids.js';

/** An erase begun and not finished this long ago is finished by the job. */
export const ERASE_FINISH_AFTER_MS = 10 * 60_000;
export type EraseDeps = EndDeps & Pick<AppDeps, 'erasing' | 'clerk'>;

/** The most a DELETE /v1/me held back by a lease tells the app to wait. */
export const LEASE_WAIT_MAX_SECONDS = 5;
const MS_PER_SECOND = 1000;

/** One of the person's leases is held: the Automatos step waits for it. */
export class LeaseHeld extends Error {
  constructor(readonly retryAfterSeconds: number) {
    super('A request of the person is still running.');
    this.name = 'LeaseHeld';
  }
}

async function refuseWhileLeased(deps: EraseDeps, personId: PersonId): Promise<void> {
  const at = deps.now();
  const until = await deps.erasing.leaseHeldUntil(personId, at);
  if (until === null) return;
  const seconds = Math.ceil((until.getTime() - at.getTime()) / MS_PER_SECOND);
  throw new LeaseHeld(Math.max(1, Math.min(LEASE_WAIT_MAX_SECONDS, seconds)));
}

async function steps(deps: EraseDeps, state: EraseState): Promise<void> {
  const { personId } = state;
  if (!state.automatosErased) {
    await refuseWhileLeased(deps, personId);
    await deps.automatos.eraseEndUser(personId);
    await deps.erasing.automatosDone(personId, deps.now());
    deps.log.info('erase.step', { person: personId, call: 'automatos' });
  }
  if (!state.clerkDeleted) {
    await deps.clerk.deleteUser(state.clerkUserId);
    await deps.erasing.clerkDone(personId, deps.now());
    deps.log.info('erase.step', { person: personId, call: 'clerk' });
  }
  for (const memberId of await deps.erasing.currentMembersOf(personId)) {
    await endMembership(deps, { memberId, at: deps.now(), banned: false });
  }
  await deps.erasing.removePerson(personId, deps.now());
  deps.log.info('erase.done', { person: personId });
}

/** Runs the erase from where it stands; throws the failure of the step that stopped it. */
export async function runErase(deps: EraseDeps, state: EraseState): Promise<void> {
  try {
    await steps(deps, state);
  } finally {
    await deps.erasing.release(state.personId);
  }
}

/** The job: finishes the erases the server owns (main.ts's timer). */
export async function finishErases(deps: EraseDeps, now: Date): Promise<void> {
  for (const personId of await deps.erasing.unfinished(now, ERASE_FINISH_AFTER_MS)) {
    const state = await deps.erasing.claim(personId, now);
    if (state === null) continue;
    try {
      await runErase(deps, state);
    } catch (error) {
      deps.log.warn('erase.failed', { person: personId, kind: errorKindOf(error) });
    }
  }
}
