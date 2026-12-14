// Ending a membership, for leave, remove and delete all alike (docs/api.md, "Leaving a group"): the
// server's records in one transaction (groups/leaving.ts), which also records what the room in
// Automatos is owed: the person taken out of it, or, when the group has gone, the room deleted.
// After the route has answered, that call is tried at once; if it fails it stays owed, and the jobs
// try it again until Automatos takes it (groups/room-work.ts).

import type { AppDeps } from '../deps.js';
import type { Leaving, Left } from './leaving.js';
import { payOwed, type RoomWorkDeps } from './room-work.js';

export type EndDeps = RoomWorkDeps & Pick<AppDeps, 'later'>;

export async function endMembership(deps: EndDeps, leaving: Leaving): Promise<Left> {
  const left = await deps.groups.leave(leaving);
  if (left.kind === 'left' && left.roomId !== null) {
    const roomId = left.roomId;
    deps.later.run('room-sync', () => payOwed(deps, { roomId, kind: 'sync', groupId: left.groupId }));
  }
  if (left.kind === 'group_gone') {
    deps.log.info('group.gone', { group: left.groupId });
    const { roomId } = left;
    if (roomId !== null) deps.later.run('room-delete', () => payOwed(deps, { roomId, kind: 'delete', groupId: null }));
  }
  return left;
}
