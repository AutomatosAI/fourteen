// The group chat's timeline (signed in, behind the consent gate, in a group). docs/api.md, "The group
// chat".
//
// GET /v1/groups/current/chat[?before=|?after=][&limit=]   the room's messages and the event lines.
//
// The members of a group share one read of the room (chat/shared-reads.ts): the table of reads is
// made once with the routes and handed to every request. No message text is logged.

import type { Request, Response } from 'express';

import type { AppDeps } from '../deps.js';
import { personOf } from '../http/consent-gate.js';
import { invalidRequest, noGroup } from '../http/failure.js';
import type { GroupState } from '../groups/store.js';
import type { Person } from '../people/store.js';
import { afterCursorOf, beforeCursorOf } from '../chat/cursors.js';
import { rosterFor } from '../chat/items.js';
import { chatQuery, PAGE_LIMIT_DEFAULT } from '../chat/schemas.js';
import type { SharedReads } from '../chat/shared-reads.js';
import { pageOf, pollOf, type Reader } from '../chat/timeline.js';
import { viewFor } from '../chat/visible.js';
import { withPhotos } from '../photos/timeline.js';
import { membershipOrRefuse } from './groups.js';
import { groupAskOf, queryWithoutGroup, type GroupAsk } from './which-group.js';

export type ChatDeps = Pick<
  AppDeps,
  'automatos' | 'chat' | 'coaches' | 'groups' | 'days' | 'log' | 'now' | 'tuning' | 'safety' | 'push' | 'later' | 'photos' | 'consents' | 'usage'
> &
  Readonly<{ reads: SharedReads }>;

export type InGroup = Readonly<{ reader: Reader; state: GroupState; memberId: string }>;

/** The person's group the ask means, as the chat reads it: its state, its roster, and the person's
 * memberId. */
export async function inGroupOrRefuse(
  deps: Pick<AppDeps, 'chat' | 'coaches' | 'groups' | 'now' | 'safety'>,
  person: Person,
  ask: GroupAsk,
): Promise<InGroup> {
  const membership = await membershipOrRefuse(deps, person, ask);
  const state = await deps.groups.stateOf(membership.groupId, deps.now());
  const me = state.members.find((member) => member.personId === person.id);
  if (me === undefined) throw noGroup(); // left between the two reads
  const roster = rosterFor(await deps.chat.rooms.rosterOf(state.id), person.id, deps.coaches);
  const view = await viewFor(deps, state, person.id);
  return { reader: { groupId: state.id, personId: person.id, members: state.members, roster, view }, state, memberId: me.memberId };
}

export function getChat(deps: ChatDeps) {
  return async (req: Request, res: Response): Promise<void> => {
    const ask = groupAskOf(req);
    const query = chatQuery.safeParse(queryWithoutGroup(req));
    if (!query.success) throw invalidRequest();
    const { reader } = await inGroupOrRefuse(deps, personOf(res), ask);
    const limit = query.data.limit ?? PAGE_LIMIT_DEFAULT;
    if (query.data.after !== undefined) {
      const polled = await pollOf(deps, reader, afterCursorOf(query.data.after, reader.groupId), limit);
      res.status(200).json(await withPhotos(deps, reader.groupId, polled));
      return;
    }
    const from =
      query.data.before === undefined ? { m: 'top' as const, e: 'top' as const } : beforeCursorOf(query.data.before, reader.groupId);
    res.status(200).json(await withPhotos(deps, reader.groupId, await pageOf(deps, reader, from, limit)));
  };
}
