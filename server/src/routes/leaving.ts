// Leaving a group, the owner removing a member, and delete all (signed in). docs/api.md, "Leaving a
// group" and "Delete all my data".
//
// POST   /v1/groups/current/leave                  the caller leaves: 204 (behind the consent gate).
// DELETE /v1/groups/current/members/{memberId}     the owner removes a current member: 204; never
//                                                  themselves (400: they leave instead).
// DELETE /v1/me                                    delete all: 204 when every step is done. Open
//                                                  before consent and with no group.
//
// Leaving and removing end the membership the same way (groups/end-membership.ts); a removed person
// cannot join that group again. No name is logged.

import type { Request, Response } from 'express';
import { z } from 'zod';

import { AutomatosError, isBusy } from '../automatos/index.js';
import { ClerkError, type ClerkUserId } from '../clerk/index.js';
import type { AppDeps } from '../deps.js';
import { endMembership } from '../groups/end-membership.js';
import { clerkUserOf } from '../http/auth.js';
import { personOf } from '../http/consent-gate.js';
import {
  automatosBusy,
  eraseClerkUnavailable,
  eraseInProgress,
  eraseUnavailable,
  invalidRequest,
  memberNotFound,
  noGroup,
  ownerOnly,
} from '../http/failure.js';
import { requestIdOf } from '../http/request-id.js';
import { logAutomatosFailure } from '../chat/private-turn.js';
import { LeaseHeld, runErase, type EraseDeps } from '../people/erase.js';
import { mineOrRefuse } from './groups.js';
import { groupAskOf } from './which-group.js';

type Deps = EraseDeps & Pick<AppDeps, 'store'>;

const MemberParam = z.uuid();

export function postLeave(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const ask = groupAskOf(req);
    const person = personOf(res);
    const { state, me } = await mineOrRefuse(deps, person, ask);
    await endMembership(deps, { memberId: me.memberId, at: deps.now(), banned: false });
    deps.log.info('group.left', { person: person.id, group: state.id, requestId: requestIdOf(res) });
    res.status(204).end();
  };
}

export function deleteMember(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const memberId = MemberParam.safeParse(req.params.memberId);
    if (!memberId.success) throw memberNotFound();
    const ask = groupAskOf(req);
    const person = personOf(res);
    const { state, me } = await mineOrRefuse(deps, person, ask);
    if (me.role !== 'owner') throw ownerOnly();
    if (memberId.data === me.memberId) throw invalidRequest();
    if (!state.members.some((member) => member.memberId === memberId.data)) throw memberNotFound();
    // The role read above is checked again under the removal's own lock (groups/leaving.ts `by`).
    const left = await endMembership(deps, { memberId: memberId.data, at: deps.now(), banned: true, by: me.memberId });
    if (left.kind === 'not_a_member') throw memberNotFound();
    if (left.kind === 'remover_gone') throw noGroup();
    if (left.kind === 'not_owner') throw ownerOnly();
    deps.log.info('member.removed', { person: person.id, group: state.id, requestId: requestIdOf(res) });
    res.status(204).end();
  };
}

/** A step's failure as the app is told it; anything else is thrown on. */
function eraseFailureOf(deps: Deps, error: unknown, requestId: string): unknown {
  if (error instanceof LeaseHeld) return automatosBusy(error.retryAfterSeconds);
  if (error instanceof AutomatosError) {
    logAutomatosFailure(deps, 'erase', error, requestId);
    return isBusy(error) ? automatosBusy(error.retryAfterSeconds ?? 1) : eraseUnavailable();
  }
  if (error instanceof ClerkError) {
    deps.log.warn('clerk.refused', { call: 'delete-user', kind: error.reason, requestId });
    return eraseClerkUnavailable();
  }
  return error;
}

/** A Clerk user with no person here has only their Clerk account to delete; its hash is kept, as
 * after a full delete, so a token made before it makes no person. */
async function deleteClerkOnly(deps: Deps, clerkUserId: ClerkUserId, requestId: string): Promise<void> {
  try {
    await deps.clerk.deleteUser(clerkUserId);
  } catch (error) {
    throw eraseFailureOf(deps, error, requestId);
  }
  await deps.erasing.markErased(clerkUserId, deps.now());
}

export function deleteMe(deps: Deps) {
  return async (_req: Request, res: Response): Promise<void> => {
    const clerkUserId = clerkUserOf(res);
    const requestId = requestIdOf(res);
    const person = await deps.store.personForClerkUser(clerkUserId);
    if (person === null) {
      await deleteClerkOnly(deps, clerkUserId, requestId);
      res.status(204).end();
      return;
    }
    const state = await deps.erasing.begin(person.id, deps.now());
    if (state === null) throw eraseInProgress();
    deps.log.info('erase.step', { person: person.id, call: 'begun', requestId });
    try {
      await runErase(deps, state);
    } catch (error) {
      throw eraseFailureOf(deps, error, requestId);
    }
    res.status(204).end();
  };
}
