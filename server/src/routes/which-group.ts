// Which of the person's groups a route means (docs/api.md, "More than one group"): the one resolver
// every route about one group goes through.
//
// - `?group={groupId}` names one: a value without a group id's shape (or sent twice) is 400
//   invalid_request, before anything is looked up; a group the person is not in now is 404 no_group,
//   the same as one that does not exist.
// - None named: for a person in one group, that one. For a person in several, a GET answers for the
//   one they joined first, and any other method is 400 group_needed: the server never guesses which
//   group a write is for. In none: 404 no_group.
//
// A route with a strict query reads it without `group` (queryWithoutGroup).

import type { Request } from 'express';
import { z } from 'zod';

import type { AppDeps } from '../deps.js';
import { groupNeeded, invalidRequest, noGroup } from '../http/failure.js';
import type { Membership } from '../groups/several.js';
import type { PersonId } from '../people/ids.js';

/** The group a request names (null for none), and whether it writes. */
export type GroupAsk = Readonly<{ groupId: string | null; write: boolean }>;

const GROUP_ID = z.uuid();

const READS: ReadonlySet<string> = new Set(['GET', 'HEAD']);

/** The request's `?group=`, checked for shape only. */
export function groupAskOf(req: Request): GroupAsk {
  const write = !READS.has(req.method);
  const raw: unknown = (req.query as Readonly<Record<string, unknown>>).group;
  if (raw === undefined) return { groupId: null, write };
  const parsed = GROUP_ID.safeParse(raw);
  if (!parsed.success) throw invalidRequest();
  return { groupId: parsed.data.toLowerCase(), write };
}

/** The query a route reads, without the `group` every route about a group takes. */
export function queryWithoutGroup(req: Request): Readonly<Record<string, unknown>> {
  const query = req.query as Readonly<Record<string, unknown>>;
  return Object.fromEntries(Object.entries(query).filter(([name]) => name !== 'group'));
}

/** The membership the ask means among the person's (joined first, first). */
export function chosenOf<T extends Readonly<{ groupId: string }>>(memberships: readonly T[], ask: GroupAsk): T {
  const [first] = memberships;
  if (first === undefined) throw noGroup();
  if (ask.groupId !== null) {
    const named = memberships.find((membership) => membership.groupId === ask.groupId);
    if (named === undefined) throw noGroup();
    return named;
  }
  if (memberships.length > 1 && ask.write) throw groupNeeded();
  return first;
}

/** The person's membership the ask means: 404 no_group, or 400 group_needed. */
export async function membershipFor(deps: Pick<AppDeps, 'groups'>, personId: PersonId, ask: GroupAsk): Promise<Membership> {
  return chosenOf(await deps.groups.membershipsOf(personId), ask);
}

/** The ask as a read: the named group, else the one joined first (for answers that are the person's). */
export const asRead = (ask: GroupAsk): GroupAsk => ({ groupId: ask.groupId, write: false });
