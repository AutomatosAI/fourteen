// Blocks (signed in, behind the consent gate, in a group). docs/api.md, "Block".
//
// GET    /v1/blocks              the people the caller blocked who are in any of their groups now,
//                                each once, by their memberId in the first group the two share.
// PUT    /v1/blocks/{memberId}   blocks the person who holds that membership: 204.
// DELETE /v1/blocks/{memberId}   unblocks them: 204, also when there was no block.
//
// A block is between two people, so it holds in every group the two share, and if either leaves
// and comes back. The memberId may be of a current member of any of the caller's groups; one of no
// current member there is 404 member_not_found; naming oneself is 400. The blocked person is never
// told.

import type { Request, Response } from 'express';
import { z } from 'zod';

import type { AppDeps } from '../deps.js';
import { personOf } from '../http/consent-gate.js';
import { invalidRequest, memberNotFound, noGroup } from '../http/failure.js';
import { requestIdOf } from '../http/request-id.js';
import type { Member } from '../groups/store.js';
import type { Person } from '../people/store.js';

type Deps = Pick<AppDeps, 'groups' | 'safety' | 'log' | 'now'>;

const MemberParam = z.uuid();

/** The current member the path names, in whichever of the caller's groups; never the caller. */
async function namedOrRefuse(deps: Deps, req: Request, person: Person): Promise<Readonly<{ groupId: string; member: Member }>> {
  const memberId = MemberParam.safeParse(req.params.memberId);
  if (!memberId.success) throw memberNotFound();
  const memberships = await deps.groups.membershipsOf(person.id);
  if (memberships.length === 0) throw noGroup();
  for (const membership of memberships) {
    const state = await deps.groups.stateOf(membership.groupId, deps.now());
    const member = state.members.find((one) => one.memberId === memberId.data);
    if (member === undefined) continue;
    if (member.personId === person.id) throw invalidRequest();
    return { groupId: state.id, member };
  }
  throw memberNotFound();
}

export function getBlocks(deps: Deps) {
  return async (_req: Request, res: Response): Promise<void> => {
    const person = personOf(res);
    const memberships = await deps.groups.membershipsOf(person.id);
    if (memberships.length === 0) throw noGroup();
    const groupIds = memberships.map((membership) => membership.groupId);
    res.status(200).json({ blocks: await deps.safety.blocks.blockedAmong(person.id, groupIds) });
  };
}

export function putBlock(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const person = personOf(res);
    const { groupId, member } = await namedOrRefuse(deps, req, person);
    await deps.safety.blocks.block(person.id, member.personId, deps.now());
    deps.log.info('block.set', { person: person.id, group: groupId, requestId: requestIdOf(res) });
    res.status(204).end();
  };
}

export function deleteBlock(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const person = personOf(res);
    const { groupId, member } = await namedOrRefuse(deps, req, person);
    await deps.safety.blocks.unblock(person.id, member.personId);
    deps.log.info('block.removed', { person: person.id, group: groupId, requestId: requestIdOf(res) });
    res.status(204).end();
  };
}
