// Ending a membership, for leave, remove and delete all alike (docs/api.md, "Leaving a group"): the
// server's records in one transaction (groups/leaving.ts), then, after the route has answered, the
// room in Automatos: the person taken out of it at once, or, when the group has gone, the room
// deleted. Both are best effort: a failure is logged, and the room catches up at its next call.

import { roomFor, type SyncDeps } from '../chat/room-sync.js';
import type { AppDeps } from '../deps.js';
import type { Leaving, Left } from './leaving.js';

export type EndDeps = SyncDeps & Pick<AppDeps, 'groups' | 'later'>;

async function catchUpRoom(deps: EndDeps, groupId: string): Promise<void> {
  const state = await deps.groups.stateOf(groupId, deps.now());
  await roomFor(deps, { groupId, members: state.members, make: false });
}

async function deleteRoom(deps: EndDeps, groupId: string, roomId: string): Promise<void> {
  await deps.automatos.deleteRoom(roomId);
  deps.log.info('room.deleted', { group: groupId });
}

export async function endMembership(deps: EndDeps, leaving: Leaving): Promise<Left> {
  const left = await deps.groups.leave(leaving);
  if (left.kind === 'left') deps.later.run('room-sync', () => catchUpRoom(deps, left.groupId));
  if (left.kind === 'group_gone') {
    deps.log.info('group.gone', { group: left.groupId });
    const { roomId } = left;
    if (roomId !== null) deps.later.run('room-delete', () => deleteRoom(deps, left.groupId, roomId));
  }
  return left;
}
