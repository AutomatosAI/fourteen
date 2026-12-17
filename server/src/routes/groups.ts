// The group routes (signed in, behind the consent gate). docs/api.md has the shapes.
//
// POST  /v1/groups          starts a group: the caller is its owner, and it has an open invite.
//                           A person may be in 5 groups: a sixth is 409 too_many_groups.
// GET   /v1/groups/current  the caller's group as they see it (groups/view.ts), with its goal.
//
// Every route under /v1/groups/current takes `?group=`: routes/which-group.ts says which group it
// means.
// PATCH /v1/groups/current  the owner changes the name, a season's targets and forfeit (the current
//                           one, or the one `seasonId` names), or the banter level.
//
// Names and the forfeit are never logged: a line holds the group's id and the person's.

import type { Request, Response } from 'express';

import type { AppDeps } from '../deps.js';
import { bodyOf } from '../http/body.js';
import { personOf } from '../http/consent-gate.js';
import { refusedOr } from './season-refusals.js';
import { alreadyInGroup, groupFull, inviteNotFound, nameRequired, nameTaken, noGroup, ownerOnly, tooManyGroups } from '../http/failure.js';
import type { Failure } from '../http/failure.js';
import { requestIdOf } from '../http/request-id.js';
import { GroupRefusal, type GroupRefusalReason } from '../groups/refusal.js';
import { createGroupBody, patchGroupBody } from '../groups/schemas.js';
import type { GroupState, Member, Membership } from '../groups/store.js';
import type { Goal } from '../goals/store.js';
import { groupViewOf, type GroupView } from '../groups/view.js';
import type { Person } from '../people/store.js';
import { PERSON_MAX_GROUPS } from '../groups/several.js';
import { groupAskOf, membershipFor, type GroupAsk } from './which-group.js';

type Deps = Pick<AppDeps, 'groups' | 'goals' | 'inviteLinkBase' | 'log' | 'now'>;

const REFUSALS: Readonly<Record<GroupRefusalReason, () => Failure>> = {
  already_in_group: alreadyInGroup,
  too_many_groups: tooManyGroups,
  group_full: groupFull,
  invite_not_found: inviteNotFound,
  name_taken: nameTaken,
};

/** A GroupRefusal as the failure the app is answered with; anything else is thrown on. */
export function failureOfRefusal(error: unknown): unknown {
  return error instanceof GroupRefusal ? REFUSALS[error.reason]() : error;
}

/** A group with its season's goal, or null (goals/store.ts). */
export type GroupWithGoal = GroupView & Readonly<{ goal: Goal | null }>;

/** The person's group as they see it now. */
export async function viewFor(deps: Deps, person: Person, groupId: string): Promise<GroupWithGoal> {
  const state = await deps.groups.stateOf(groupId, deps.now());
  return { ...groupViewOf(state, person.id, deps.inviteLinkBase), goal: await deps.goals.goalOf(state.season.id) };
}

/** The person's group the ask means (routes/which-group.ts), or 404 no_group / 400 group_needed. */
export async function membershipOrRefuse(deps: Pick<AppDeps, 'groups'>, person: Person, ask: GroupAsk): Promise<Membership> {
  return membershipFor(deps, person.id, ask);
}

export type Mine = Readonly<{ state: GroupState; me: Member }>;

/** The person's group the ask means as it stands, and their own membership in it; or 404 no_group. */
export async function mineOrRefuse(deps: Pick<AppDeps, 'groups' | 'now'>, person: Person, ask: GroupAsk): Promise<Mine> {
  const membership = await membershipOrRefuse(deps, person, ask);
  const state = await deps.groups.stateOf(membership.groupId, deps.now());
  const me = state.members.find((member) => member.personId === person.id);
  if (me === undefined) throw noGroup(); // left between the two reads
  return { state, me };
}

/** The person's group the ask means when they own it: 404 no_group, or 403 owner_only. */
export async function ownedOrRefuse(deps: Pick<AppDeps, 'groups'>, person: Person, ask: GroupAsk): Promise<Membership> {
  const membership = await membershipOrRefuse(deps, person, ask);
  if (membership.role !== 'owner') throw ownerOnly();
  return membership;
}

/** A person may start or join a group only with a name and while in fewer than 5 (the database
 * holds the 5 too, when two race). Being in the joined group already is the join's own refusal. */
export async function refuseUnlessFree(deps: Pick<AppDeps, 'groups'>, person: Person): Promise<void> {
  if (person.displayName === null) throw nameRequired();
  if ((await deps.groups.membershipsOf(person.id)).length >= PERSON_MAX_GROUPS) throw tooManyGroups();
}

export function postGroup(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const body = bodyOf(createGroupBody, req);
    const person = personOf(res);
    await refuseUnlessFree(deps, person);
    let groupId: string;
    try {
      groupId = await deps.groups.create(person.id, body, deps.now());
    } catch (error) {
      throw failureOfRefusal(error);
    }
    deps.log.info('group.created', { group: groupId, person: person.id, requestId: requestIdOf(res) });
    res.status(201).json({ group: await viewFor(deps, person, groupId) });
  };
}

export function getCurrentGroup(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const ask = groupAskOf(req);
    const person = personOf(res);
    const membership = await membershipOrRefuse(deps, person, ask);
    res.status(200).json({ group: await viewFor(deps, person, membership.groupId) });
  };
}

export function patchCurrentGroup(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const patch = bodyOf(patchGroupBody, req);
    const ask = groupAskOf(req);
    const person = personOf(res);
    const membership = await ownedOrRefuse(deps, person, ask);
    await refusedOr(deps.groups.update(membership.groupId, patch, deps.now()));
    deps.log.info('group.updated', { group: membership.groupId, requestId: requestIdOf(res) });
    res.status(200).json({ group: await viewFor(deps, person, membership.groupId) });
  };
}
