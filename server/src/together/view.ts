// The rooms as a person is given them: the whole of one (docs/api.md, "Train together"), the group's now,
// Today's line, the one an id names, and the one a report is about. Who sees a room, and whom in it, is
// room.ts's to say; here is only who asks: their membership in the room's group, and every membership a
// block keeps from them, either way (safety/blocks-store.ts `apartIn`).
//
// A room an id names is looked for among the caller's own groups and nowhere else. One of another group,
// one that is not there and one they may not see are all null here, and one 404 to the caller.

import type { Workout } from '../book/content.js';
import type { Writer } from '../book/store.js';
import type { Viewer } from '../challenges/view.js';
import type { AppDeps } from '../deps.js';
import type { Membership } from '../groups/several.js';
import type { PersonId } from '../people/ids.js';
import { currentOf, isJustOver, isOpenTo, readsRoom, seenOf, todayRoomOf, type Room, type RoomViewer } from './room.js';
import type { TogetherToday, TogetherView } from './schemas.js';

export type TogetherDeps = Pick<AppDeps, 'chat' | 'groups' | 'safety'>;

/** A room as its viewer finds it. */
export type SeenRoom = Readonly<{ room: Room; viewer: RoomViewer }>;

/** The viewer a person is in a group: their membership, and whom they are kept apart from there. */
export async function roomViewerOf(deps: Pick<AppDeps, 'safety'>, personId: PersonId, { groupId, memberId }: Pick<Membership, 'groupId' | 'memberId'>): Promise<RoomViewer> {
  return { memberId, apart: await deps.safety.blocks.apartIn(personId, groupId) };
}

/** The room as the viewer reads it, its workout with it; null when the workout has gone or cannot be read. */
export async function answerOf(deps: Pick<AppDeps, 'chat'>, { room, viewer }: SeenRoom, at: Date): Promise<TogetherView | null> {
  const content = await deps.chat.together.workoutOf(room.id);
  if (content === null) return null;
  const { state, by, startsAt, people } = seenOf(room, viewer, at);
  return { id: room.id, state, by, writer: room.writer, checkIn: room.checkIn, content, startsAt, now: at.toISOString(), people };
}

/** The room `id` names in one of the person's groups, seen as they see it; null in none. It may be over. */
async function roomInTheirs(deps: TogetherDeps, personId: PersonId, id: string, memberships: readonly Membership[]): Promise<SeenRoom | null> {
  const room = await deps.chat.together.roomOf(id);
  const membership = memberships.find((one) => one.groupId === room?.groupId);
  if (room === null || membership === undefined) return null;
  return { room, viewer: await roomViewerOf(deps, personId, membership) };
}

/** The room `{id}` names, for the person: one in a group they are in now, that is not over and that they may see. */
export async function openRoomFor(deps: TogetherDeps, personId: PersonId, id: string, at: Date): Promise<SeenRoom | null> {
  const found = await roomInTheirs(deps, personId, id, await deps.groups.membershipsOf(personId));
  return found !== null && isOpenTo(found.room, found.viewer, at) ? found : null;
}

/** The same, and one they read now (room.ts `readsRoom`): whose stream they may hold. */
export async function readRoomFor(deps: TogetherDeps, personId: PersonId, id: string, at: Date): Promise<SeenRoom | null> {
  const found = await openRoomFor(deps, personId, id, at);
  return found !== null && readsRoom(found.room, found.viewer, at) ? found : null;
}

/** The group's room for the member (GET /v1/together/current), or null. */
export async function currentFor(deps: TogetherDeps, personId: PersonId, membership: Membership, at: Date): Promise<TogetherView | null> {
  const viewer = await roomViewerOf(deps, personId, membership);
  const rooms = await deps.chat.together.roomsIn(membership.groupId, at);
  const room = rooms.length === 0 ? null : currentOf(rooms, viewer, at, await deps.chat.together.isBusy(personId, at));
  return room === null ? null : answerOf(deps, { room, viewer }, at);
}

/** Today's `together` for the viewer, or null. */
export async function togetherTodayOf(deps: Pick<AppDeps, 'chat'>, groupId: string, viewer: Viewer, at: Date): Promise<TogetherToday | null> {
  const rooms = await deps.chat.together.roomsIn(groupId, at);
  if (rooms.length === 0) return null;
  const reader: RoomViewer = { memberId: viewer.memberId, apart: viewer.view.apart };
  const room = todayRoomOf(rooms, reader, at, await deps.chat.together.isBusy(viewer.personId, at));
  if (room === null) return null;
  const { by, state } = seenOf(room, reader, at);
  return { id: room.id, by, title: room.title, state: state === 'waiting' ? 'waiting' : 'going' };
}

export type ReportedRoom = Readonly<{ groupId: string; content: Workout; writer: Writer | null }>;

/** The room a report is about: one the person can read now, or one over in the last hour that they were in. */
export async function reportedRoomFor(deps: TogetherDeps, personId: PersonId, id: string, memberships: readonly Membership[], at: Date): Promise<ReportedRoom | null> {
  const found = await roomInTheirs(deps, personId, id, memberships);
  if (found === null || !(isOpenTo(found.room, found.viewer, at) || isJustOver(found.room, found.viewer, at))) return null;
  const content = await deps.chat.together.workoutOf(found.room.id);
  return content === null ? null : { groupId: found.room.groupId, content, writer: found.room.writer };
}
