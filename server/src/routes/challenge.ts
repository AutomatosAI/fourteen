// The owner's swap of the week's challenge (signed in, behind the consent gate). docs/api.md, "The
// week's challenge".
//
// POST /v1/groups/current/challenge/swap   → 200 with Today's answer.
//
// 404 no_group; 403 owner_only; 409 challenge_settled when the week has no challenge, someone has
// done it, it was swapped already this week or there is no kind to swap to. The swap changes the
// `challenge_set` line in place and pushes nothing.

import type { Request, Response } from 'express';

import { swapChallenge } from '../challenges/week.js';
import type { AppDeps } from '../deps.js';
import { personOf } from '../http/consent-gate.js';
import { challengeSettled } from '../http/failure.js';
import { ownedOrRefuse } from './groups.js';
import { groupAskOf } from './which-group.js';
import { todayAnswerOf } from './today.js';

type Deps = Pick<AppDeps, 'chat' | 'days' | 'groups' | 'push' | 'log' | 'now' | 'later' | 'safety' | 'photos' | 'training'>;

export function postChallengeSwap(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const ask = groupAskOf(req);
    const person = personOf(res);
    const membership = await ownedOrRefuse(deps, person, ask);
    const at = deps.now();
    const state = await deps.groups.stateOf(membership.groupId, at);
    if ((await swapChallenge(deps, state, at)) === 'settled') throw challengeSettled();
    res.status(200).json(await todayAnswerOf(deps, person, { groupId: membership.groupId, write: false }));
  };
}
