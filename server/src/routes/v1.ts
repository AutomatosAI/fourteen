// Every route under /v1, in one table: its method, its path, whether it runs behind the consent
// gate, and its handlers. app.ts mounts each behind the sign-in check and the per-person limit, then
// the gate where it says so. server/route-manifest.json lists the same routes, and
// src/__tests__/route-manifest.test.ts fails when the two differ.
//
// Only GET /v1/me and POST /v1/consent are open before consent: the app needs them to show and
// record the wording. Every other route answers 403 consent_required until it is on record on the
// server and in Automatos (http/consent-gate.ts).

import type { RequestHandler } from 'express';

import { sharedReads } from '../chat/shared-reads.js';
import { tuningOf, type AppDeps } from '../deps.js';
import { personLimit } from '../http/person-limit.js';
import { getChat } from './chat.js';
import { postChatMessage } from './chat-post.js';
import { postCoachTurn } from './coaches.js';
import { deleteMemories, deleteMemory, getMemories } from './memories.js';
import { deletePintFollowUp, postPint } from './pint.js';
import { postConsent } from './consent.js';
import { deleteCheckIn, postCheckIn, putDryDay, putTargets } from './days.js';
import { getCurrentGroup, patchCurrentGroup, postGroup } from './groups.js';
import { deleteInvite, getInvite, postInvite, postJoin } from './invites.js';
import { getMe, putName } from './me.js';
import { getBoards, getMyDays, getToday } from './today.js';

export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export type V1Route = Readonly<{
  method: Method;
  /** Express's pattern: `:name` for a parameter. */
  path: string;
  gated: boolean;
  /** Takes an invite code: runs behind the wrong-code limit. */
  takesCode?: true;
  /** Runs after the gate, before the handler (a route's own limit). */
  before?: readonly RequestHandler[];
  handler: RequestHandler;
}>;

/** The group-post limit: its own bucket per person, beside the per-person one on every route. */
function postLimit(deps: AppDeps): RequestHandler {
  const tuning = tuningOf(deps);
  return personLimit({ burst: tuning.postBurst, refillMs: tuning.postRefillMs, now: () => deps.now().getTime(), log: deps.log });
}

export function v1Routes(deps: AppDeps): readonly V1Route[] {
  const chat = { ...deps, reads: sharedReads() };
  return [
    { method: 'GET', path: '/v1/me', gated: false, handler: getMe(deps) },
    { method: 'POST', path: '/v1/consent', gated: false, handler: postConsent(deps) },
    { method: 'PUT', path: '/v1/me/name', gated: true, handler: putName(deps) },
    { method: 'POST', path: '/v1/groups', gated: true, handler: postGroup(deps) },
    { method: 'GET', path: '/v1/groups/current', gated: true, handler: getCurrentGroup(deps) },
    { method: 'PATCH', path: '/v1/groups/current', gated: true, handler: patchCurrentGroup(deps) },
    { method: 'POST', path: '/v1/groups/current/invite', gated: true, handler: postInvite(deps) },
    { method: 'DELETE', path: '/v1/groups/current/invite', gated: true, handler: deleteInvite(deps) },
    { method: 'GET', path: '/v1/invites/:code', gated: true, takesCode: true, handler: getInvite(deps) },
    { method: 'POST', path: '/v1/invites/:code/join', gated: true, takesCode: true, handler: postJoin(deps) },
    { method: 'PUT', path: '/v1/me/targets', gated: true, handler: putTargets(deps) },
    { method: 'PUT', path: '/v1/dry-days/:date', gated: true, handler: putDryDay(deps) },
    { method: 'POST', path: '/v1/check-ins', gated: true, handler: postCheckIn(deps) },
    { method: 'DELETE', path: '/v1/check-ins/:date', gated: true, handler: deleteCheckIn(deps) },
    { method: 'GET', path: '/v1/today', gated: true, handler: getToday(deps) },
    { method: 'GET', path: '/v1/me/days', gated: true, handler: getMyDays(deps) },
    { method: 'GET', path: '/v1/boards', gated: true, handler: getBoards(deps) },
    { method: 'POST', path: '/v1/coaches/:coach/turns', gated: true, handler: postCoachTurn(deps) },
    { method: 'GET', path: '/v1/memories', gated: true, handler: getMemories(deps) },
    { method: 'DELETE', path: '/v1/memories', gated: true, handler: deleteMemories(deps) },
    { method: 'DELETE', path: '/v1/memories/:id', gated: true, handler: deleteMemory(deps) },
    { method: 'GET', path: '/v1/groups/current/chat', gated: true, handler: getChat(chat) },
    {
      method: 'POST',
      path: '/v1/groups/current/chat/messages',
      gated: true,
      before: [postLimit(deps)],
      handler: postChatMessage(chat),
    },
    { method: 'POST', path: '/v1/pint', gated: true, handler: postPint(deps) },
    { method: 'DELETE', path: '/v1/pint/follow-up', gated: true, handler: deletePintFollowUp(deps) },
  ];
}
