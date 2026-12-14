// Blocks (signed in, behind the consent gate, in a group). docs/api.md, "Block".
//
// GET    /v1/blocks              the people the caller blocked who are in their group now.
// PUT    /v1/blocks/{memberId}   blocks the person who holds that membership: 204.
// DELETE /v1/blocks/{memberId}   unblocks them: 204, also when there was no block.
//
// A block is by person, so it holds if either leaves and comes back. A memberId of no current
// member is 404 member_not_found; naming oneself is 400. The blocked person is never told.

import type { Request, Response } from 'express';
import { z } from 'zod';

import type { AppDeps } from '../deps.js';
import { personOf } from '../http/consent-gate.js';
import { invalidRequest, memberNotFound } from '../http/failure.js';
import { requestIdOf } from '../http/request-id.js';
import type { Member } from '../groups/store.js';
import type { Person } from '../people/store.js';
import { mineOrRefuse } from './groups.js';

type Deps = Pick<AppDeps, 'groups' | 'safety' | 'log' | 'now'>;

const MemberParam = z.uuid();

/** The current member the path names, and the caller's group; never the caller. */
async function namedOrRefuse(deps: Deps, req: Request, person: Person): Promise<Readonly<{ groupId: string; member: Member }>> {
  const memberId = MemberParam.safeParse(req.params.memberId);
  if (!memberId.success) throw memberNotFound();
  const { state, me } = await mineOrRefuse(deps, person);
  if (memberId.data === me.memberId) throw invalidRequest();
  const member = state.members.find((one) => one.memberId === memberId.data);
  if (member === undefined) throw memberNotFound();
  return { groupId: state.id, member };
}

export function getBlocks(deps: Deps) {
  return async (_req: Request, res: Response): Promise<void> => {
    const person = personOf(res);
    const { state } = await mineOrRefuse(deps, person);
    res.status(200).json({ blocks: await deps.safety.blocks.blockedIn(person.id, state.id) });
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
