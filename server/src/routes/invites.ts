// The invite routes (signed in, behind the consent gate). docs/api.md has the shapes.
//
// POST   /v1/groups/current/invite  the owner makes a new invite; the open one stops working.
// DELETE /v1/groups/current/invite  the owner cancels the open invite.
// GET    /v1/invites/{code}          what "Join" shows.
// POST   /v1/invites/{code}/join     joins the code's group.
//
// The last two take a code in any case, behind the wrong-code limit (http/wrong-code-limit.ts). A
// code that never existed, has expired, was cancelled or was replaced is one answer, 404
// invite_not_found, from one query (invites/store.ts); a code without a code's shape is the same
// answer without asking the database. A code is never logged.

import type { Request, Response } from 'express';

import type { AppDeps } from '../deps.js';
import { personOf } from '../http/consent-gate.js';
import { inviteNotFound } from '../http/failure.js';
import { requestIdOf } from '../http/request-id.js';
import { GroupRefusal } from '../groups/refusal.js';
import { GROUP_MAX_PEOPLE } from '../groups/season.js';
import { inviteViewOf } from '../groups/view.js';
import { inviteCodeOf, type InviteCode } from '../invites/codes.js';
import { failureOfRefusal, ownedOrRefuse, refuseUnlessFree, viewFor } from './groups.js';
import { groupAskOf } from './which-group.js';

type Deps = Pick<AppDeps, 'groups' | 'goals' | 'invites' | 'inviteLinkBase' | 'log' | 'now'>;

/** The code in the path, as stored, or 404 invite_not_found (logged without the code). */
function codeOrRefuse(deps: Pick<AppDeps, 'log'>, req: Request, res: Response): InviteCode {
  const code = inviteCodeOf(req.params.code);
  if (code === null) throw notFoundLogged(deps, res);
  return code;
}

function notFoundLogged(deps: Pick<AppDeps, 'log'>, res: Response): Error {
  deps.log.info('invite.not_found', { requestId: requestIdOf(res) });
  return inviteNotFound();
}

export function postInvite(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const membership = await ownedOrRefuse(deps, personOf(res), groupAskOf(req));
    const invite = await deps.invites.replace(membership.groupId, deps.now());
    deps.log.info('invite.created', { group: membership.groupId, requestId: requestIdOf(res) });
    res.status(201).json(inviteViewOf(invite, deps.inviteLinkBase));
  };
}

export function deleteInvite(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const membership = await ownedOrRefuse(deps, personOf(res), groupAskOf(req));
    await deps.invites.cancel(membership.groupId, deps.now());
    deps.log.info('invite.cancelled', { group: membership.groupId, requestId: requestIdOf(res) });
    res.status(204).end();
  };
}

export function getInvite(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const code = codeOrRefuse(deps, req, res);
    const preview = await deps.invites.preview(code, personOf(res).id, deps.now());
    if (preview === null) throw notFoundLogged(deps, res);
    res.status(200).json({ ...preview, full: preview.people >= GROUP_MAX_PEOPLE });
  };
}

export function postJoin(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const person = personOf(res);
    await refuseUnlessFree(deps, person);
    const code = codeOrRefuse(deps, req, res);
    let groupId: string;
    try {
      groupId = await deps.invites.join(code, person.id, deps.now());
    } catch (error) {
      if (error instanceof GroupRefusal && error.reason === 'invite_not_found') throw notFoundLogged(deps, res);
      throw failureOfRefusal(error);
    }
    deps.log.info('group.joined', { group: groupId, person: person.id, requestId: requestIdOf(res) });
    res.status(200).json({ group: await viewFor(deps, person, groupId) });
  };
}
