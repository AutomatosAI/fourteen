// The group's goal, and the figure a member adds to it (signed in, behind the consent gate).
// docs/api.md, "The group's goal". Each acts on the group `?group=` names (routes/which-group.ts).
//
// PUT    /v1/groups/current/goal   { title, currency, target }: the owner names the season's goal, or
//                                  changes it. 200 { goal }, as GET /v1/groups/current carries it.
// DELETE /v1/groups/current/goal   the owner takes it away, with every figure in it. 204, also with none.
// PUT    /v1/me/goal-share         { amount, currency, start? }: the one figure the person adds, worked
//                                  out on their phone. `start: true` (only their own tap) turns it on;
//                                  without it only a figure that is on is changed (409 not_sharing). 200 { amount }.
// DELETE /v1/me/goal-share         their figure goes at once. 204, also when nothing was added.
//
// In order: the body and `?group=` (400), the wording that names it for a figure (403
// more_consent_required), the group (404 no_group), its owner for the goal (403 owner_only), then
// the goal (409). It is tracking only: no money moves. It scores nothing, reaches no coach and is
// never pushed. A log line holds the group and the person: never the title, the money or a figure.

import type { Request, Response } from 'express';

import { refuseWithoutMoreConsent } from '../consent/more.js';
import type { AppDeps } from '../deps.js';
import { goalChange } from '../goals/refusal.js';
import { goalBody, goalShareBody } from '../goals/schemas.js';
import { bodyOf } from '../http/body.js';
import { personOf } from '../http/consent-gate.js';
import { requestIdOf } from '../http/request-id.js';
import { mineOrRefuse, ownedOrRefuse } from './groups.js';
import { groupAskOf } from './which-group.js';

type Deps = Pick<AppDeps, 'goals' | 'groups' | 'consents' | 'log' | 'now'>;

export function putGoal(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const body = bodyOf(goalBody, req);
    const ask = groupAskOf(req);
    const person = personOf(res);
    const { groupId } = await ownedOrRefuse(deps, person, ask);
    await goalChange(deps.goals.set({ groupId, personId: person.id, at: deps.now() }, body));
    deps.log.info('goal.set', { group: groupId, person: person.id, requestId: requestIdOf(res) });
    const state = await deps.groups.stateOf(groupId, deps.now());
    res.status(200).json({ goal: await deps.goals.goalOf(state.season.id) });
  };
}

export function deleteGoal(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const ask = groupAskOf(req);
    const person = personOf(res);
    const { groupId } = await ownedOrRefuse(deps, person, ask);
    await goalChange(deps.goals.remove({ groupId, personId: person.id, at: deps.now() }));
    deps.log.info('goal.removed', { group: groupId, person: person.id, requestId: requestIdOf(res) });
    res.status(204).end();
  };
}

export function putGoalShare(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const body = bodyOf(goalShareBody, req);
    const ask = groupAskOf(req);
    const person = personOf(res);
    await refuseWithoutMoreConsent(deps, person.id);
    const { state, me } = await mineOrRefuse(deps, person, ask);
    await goalChange(deps.goals.share({ groupId: state.id, memberId: me.memberId, at: deps.now() }, body));
    deps.log.info('goal_share.set', { person: person.id, group: state.id, requestId: requestIdOf(res) });
    res.status(200).json({ amount: body.amount });
  };
}

export function deleteGoalShare(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const ask = groupAskOf(req);
    const person = personOf(res);
    const { state, me } = await mineOrRefuse(deps, person, ask);
    await deps.goals.stopSharing(me.memberId);
    deps.log.info('goal_share.removed', { person: person.id, group: state.id, requestId: requestIdOf(res) });
    res.status(204).end();
  };
}
