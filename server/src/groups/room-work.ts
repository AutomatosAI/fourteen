// The calls to a group's room in Automatos that leaving and removing owe (chat/rooms-owed-store.ts):
// the room's delete when the group has gone, or its sync (the member taken out) when a member left.
// Each is tried once right after the route's answer, then by the jobs, further apart each time,
// until Automatos takes it: a delete answered 404 is done (the room is gone). Nothing is dropped:
// a call still owed OWED_OVERDUE_MS after it became owed is logged as an error once a day
// (room.owed_overdue) and tried on.

import { roomFor, type SyncDeps } from '../chat/room-sync.js';
import type { Owed } from '../chat/rooms-owed-store.js';
import type { AppDeps } from '../deps.js';
import { errorKindOf } from '../logger.js';

export type RoomWorkDeps = SyncDeps & Pick<AppDeps, 'groups'>;

/** A call still owed this long after it became owed is logged as an error, once a day. */
export const OWED_OVERDUE_MS = 7 * 86_400_000;
const DAY_MS = 86_400_000;
/** The most owed calls one run of the job tries. */
const OWED_A_RUN = 100;

/** The room put in step with the group's current members (no room is made). */
export async function catchUpRoom(deps: RoomWorkDeps, groupId: string): Promise<void> {
  const state = await deps.groups.stateOf(groupId, deps.now());
  await roomFor(deps, { groupId, members: state.members, make: false });
}

/** Makes the owed call; once Automatos has taken it, the row goes. Throws when it failed. */
export async function payOwed(deps: RoomWorkDeps, owed: Pick<Owed, 'roomId' | 'kind' | 'groupId'>): Promise<void> {
  if (owed.kind === 'delete') {
    await deps.automatos.deleteRoom(owed.roomId);
    deps.log.info('room.deleted', {});
  } else if (owed.groupId !== null) {
    await catchUpRoom(deps, owed.groupId);
  }
  await deps.chat.owed.done(owed.roomId, owed.kind);
}

async function failed(deps: RoomWorkDeps, owed: Owed, now: Date, error: unknown): Promise<void> {
  const fields = { kind: owed.kind, call: errorKindOf(error), ...(owed.groupId === null ? {} : { group: owed.groupId }) };
  deps.log.warn('room.owed_failed', fields);
  const overdue = now.getTime() - owed.owedSince.getTime() >= OWED_OVERDUE_MS;
  const warnedToday = owed.warnedAt !== null && now.getTime() - owed.warnedAt.getTime() < DAY_MS;
  if (!overdue || warnedToday) return;
  deps.log.error('room.owed_overdue', { ...fields, count: Math.floor((now.getTime() - owed.owedSince.getTime()) / DAY_MS) });
  await deps.chat.owed.warned(owed.roomId, owed.kind, now);
}

/** The job: tries every owed call that is due (jobs.ts). */
export async function payOwedRooms(deps: RoomWorkDeps, now: Date): Promise<void> {
  for (const owed of await deps.chat.owed.claimDue(now, OWED_A_RUN)) {
    try {
      await payOwed({ ...deps, now: () => now }, owed);
    } catch (error) {
      await failed(deps, owed, now, error);
    }
  }
}
