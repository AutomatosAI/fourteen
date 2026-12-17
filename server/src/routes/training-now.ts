// "Tom is training now" (signed in, behind the consent gate). docs/api.md, "Training now".
//
// POST /v1/training-now   no body → 204. The person has started the player.
//
// It names no group: it goes to each of the person's groups where they tell the group when they start
// (`tellsOnStart`), and to none is a 204 too. Each such group's Today shows them for 90 minutes; the
// others there are pushed once, however many groups they share (push/send.ts), and at most once a
// person starting in 3 hours: a start inside them moves Today's 90 minutes and pushes nobody
// (training/store.ts). No timeline line. The log holds the person and a count of groups only.

import type { Request, Response } from 'express';
import { z } from 'zod';

import type { AppDeps } from '../deps.js';
import { tellsOnStart } from '../groups/sharing.js';
import { bodyOf } from '../http/body.js';
import { personOf } from '../http/consent-gate.js';
import { requestIdOf } from '../http/request-id.js';
import type { PersonId } from '../people/ids.js';
import { pushOnceLater } from '../push/send.js';

type Deps = Pick<AppDeps, 'groups' | 'training' | 'push' | 'log' | 'now' | 'later'>;

const NoBody = z.union([z.undefined(), z.strictObject({})]);

/** The person's groups they tell when they start, joined first, first. */
async function groupsToTell(deps: Deps, personId: PersonId, at: Date): Promise<string[]> {
  const memberships = await deps.groups.membershipsOf(personId);
  const states = await Promise.all(memberships.map((membership) => deps.groups.stateOf(membership.groupId, at)));
  return states
    .filter((state) => state.members.some((member) => member.personId === personId && tellsOnStart(member)))
    .map((state) => state.id);
}

export function postTrainingNow(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    bodyOf(NoBody, req);
    const person = personOf(res);
    const at = deps.now();
    const groupIds = await groupsToTell(deps, person.id, at);
    const started = await deps.training.start(person.id, groupIds, at);
    if (started.groupIds.length > 0) {
      deps.log.info('training_now.told', { person: person.id, count: started.groupIds.length, requestId: requestIdOf(res) });
    }
    res.status(204).end();
    if (!started.push) return;
    const told = groupIds.filter((groupId) => started.groupIds.includes(groupId));
    pushOnceLater(
      deps,
      told.map((groupId) => ({ kind: 'training_now' as const, groupId, by: person.id })),
    );
  };
}
