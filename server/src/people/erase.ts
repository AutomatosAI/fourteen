// Delete all my data (docs/api.md, "Delete all my data"): the steps after the mark, in order, each
// one skipped when an earlier run finished it, and each failure stopping the run there, nothing
// after it having run:
// 1. (the mark, by the caller: erase-store.ts `begin`, or the job's `claim`)
// 2. Automatos erases the end user (a 404, no consent record, counts as done);
// 3. Clerk deletes the user (a 404 counts as done);
// 4. the membership ends as leaving ends it (the group gets a new owner, or goes), then the
//    person's row and everything that hangs off it (erase-store.ts `removePerson`).
// The claim is given back whatever happens, so the same call, or the job, carries on from there.
//
// The job finishes an erase the phone can no longer call (the Clerk step done) and any left
// unfinished for ERASE_FINISH_AFTER_MS.

import type { AppDeps } from '../deps.js';
import { endMembership, type EndDeps } from '../groups/end-membership.js';
import { errorKindOf } from '../logger.js';
import type { EraseState } from './erase-store.js';

/** An erase begun and not finished this long ago is finished by the job. */
export const ERASE_FINISH_AFTER_MS = 10 * 60_000;

export type EraseDeps = EndDeps & Pick<AppDeps, 'erasing' | 'clerk'>;

async function steps(deps: EraseDeps, state: EraseState): Promise<void> {
  const { personId } = state;
  if (!state.automatosErased) {
    await deps.automatos.eraseEndUser(personId);
    await deps.erasing.automatosDone(personId, deps.now());
    deps.log.info('erase.step', { person: personId, call: 'automatos' });
  }
  if (!state.clerkDeleted) {
    await deps.clerk.deleteUser(state.clerkUserId);
    await deps.erasing.clerkDone(personId, deps.now());
    deps.log.info('erase.step', { person: personId, call: 'clerk' });
  }
  const memberId = await deps.erasing.currentMemberOf(personId);
  if (memberId !== null) await endMembership(deps, { memberId, at: deps.now(), banned: false });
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
