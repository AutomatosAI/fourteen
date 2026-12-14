// The group's room in Automatos, brought up to date before every call to it.
//
// The room should hold every current member, by person id and display name (with a curly ’ sent as
// a straight '), and the three coaches. The server keeps what it last put in (rooms-store.ts
// `synced`) and sends only the difference: removals, then renames, then adds. A rename Automatos
// refuses as taken (two members swapping names) is done as a removal and an add after the other
// renames. If a call is refused as not found or conflicting, what Automatos holds is read back once
// and the difference sent again; a room that is gone is made anew (its messages are gone with it).
//
// A room is made only when the group needs one to post into (`make`); a read of a group without
// one reads no messages. Starting a group, joining and renaming never call this.
//
// A member whose delete all has begun is not wanted in the room: no sync adds or renames them
// again, whoever's request runs it (Automatos erases their words by author, in the room or not).

import { AutomatosError, refusedWith, type RoomMember } from '../automatos/index.js';
import type { CoreRoom } from '../automatos/index.js';
import type { AppDeps } from '../deps.js';
import { automatosBusy } from '../http/failure.js';
import type { PersonId } from '../people/ids.js';
import type { Member } from '../groups/store.js';
import { nameForAutomatos } from '../text/names.js';
import { agentIdsOf } from './coaches.js';
import type { Synced } from './rooms-store.js';
import { ROOM_TITLE } from './words.js';

/** A group's member as a sync reads them. */
export type WantedMember = Pick<Member, 'personId' | 'displayName' | 'erasing'>;

export type SyncDeps = Pick<AppDeps, 'automatos' | 'chat' | 'coaches' | 'log' | 'now'>;

/** The wait a request is told to take while another makes the group's room. */
export const ROOM_BEING_MADE_SECONDS = 2;
const MAX_TRIES = 2;

export function wantedOf(members: readonly WantedMember[], deps: Pick<AppDeps, 'coaches'>): Synced {
  return {
    members: Object.fromEntries(
      members.filter((member) => !member.erasing).map((member) => [member.personId, nameForAutomatos(member.displayName)]),
    ),
    agents: agentIdsOf(deps.coaches),
  };
}

function sameSynced(a: Synced, b: Synced): boolean {
  const keysA = Object.keys(a.members).sort();
  const keysB = Object.keys(b.members).sort();
  return (
    keysA.length === keysB.length &&
    keysA.every((key, index) => key === keysB[index] && a.members[key] === b.members[key]) &&
    [...a.agents].sort().join(',') === [...b.agents].sort().join(',')
  );
}

function membersOf(synced: Synced): RoomMember[] {
  return [
    ...Object.entries(synced.members).map(([id, name]) => ({ type: 'end_user' as const, id: id as PersonId, name })),
    ...synced.agents.map((id) => ({ type: 'agent' as const, id })),
  ];
}

/** What a room holds, as the server keeps it. */
export function syncedOfRoom(room: CoreRoom): Synced {
  return {
    members: Object.fromEntries(
      room.members.flatMap((member) => (member.type === 'end_user' ? [[member.id, member.name ?? '']] : [])),
    ),
    agents: room.members.flatMap((member) => (member.type === 'agent' && member.id !== null ? [member.id.toLowerCase()] : [])),
  };
}

async function renameOrRequeue(deps: SyncDeps, roomId: string, personId: string, name: string): Promise<boolean> {
  try {
    await deps.automatos.renameRoomMember(roomId, personId as PersonId, name);
    return false;
  } catch (error) {
    if (!refusedWith(error, 409)) throw error;
    await deps.automatos.removeRoomMember(roomId, 'end_user', personId);
    return true;
  }
}

async function removals(deps: SyncDeps, roomId: string, from: Synced, to: Synced): Promise<void> {
  for (const id of Object.keys(from.members).filter((id) => to.members[id] === undefined)) {
    await deps.automatos.removeRoomMember(roomId, 'end_user', id);
  }
  for (const id of from.agents.filter((id) => !to.agents.includes(id))) {
    await deps.automatos.removeRoomMember(roomId, 'agent', id);
  }
}

/** The renames; the ids of the members removed to be added again. */
async function renames(deps: SyncDeps, roomId: string, from: Synced, to: Synced): Promise<string[]> {
  const requeued: string[] = [];
  for (const [id, name] of Object.entries(to.members)) {
    const held = from.members[id];
    if (held !== undefined && held !== name && (await renameOrRequeue(deps, roomId, id, name))) requeued.push(id);
  }
  return requeued;
}

async function adds(deps: SyncDeps, roomId: string, from: Synced, to: Synced, requeued: readonly string[]): Promise<void> {
  const people = Object.entries(to.members).filter(([id]) => from.members[id] === undefined || requeued.includes(id));
  for (const [id, name] of people) {
    await deps.automatos.addRoomMember(roomId, { type: 'end_user', id: id as PersonId, name });
  }
  for (const id of to.agents.filter((id) => !from.agents.includes(id))) {
    await deps.automatos.addRoomMember(roomId, { type: 'agent', id });
  }
}

/** Sends the difference between what the room holds and what it should. */
async function applyDifference(deps: SyncDeps, roomId: string, from: Synced, to: Synced): Promise<void> {
  await removals(deps, roomId, from, to);
  const requeued = await renames(deps, roomId, from, to);
  await adds(deps, roomId, from, to, requeued);
}

async function makeRoom(deps: SyncDeps, groupId: string, wanted: Synced): Promise<string> {
  try {
    const room = await deps.automatos.createRoom(ROOM_TITLE, membersOf(wanted));
    await deps.chat.rooms.made(groupId, room.id, wanted);
    deps.log.info('room.made', { group: groupId, count: Object.keys(wanted.members).length });
    return room.id;
  } catch (error) {
    await deps.chat.rooms.unclaim(groupId);
    throw error;
  }
}

const recoverable = (error: unknown): boolean => refusedWith(error, 404) || refusedWith(error, 409);

/** Reads the room back after a refused call: its id when it still exists (with the difference sent
 * again), or null when it is gone (and the server forgot it). */
export async function recoverRoom(deps: SyncDeps, groupId: string, roomId: string, wanted: Synced): Promise<string | null> {
  const room = await deps.automatos.getRoom(roomId);
  if (room === null) {
    await deps.chat.rooms.forget(groupId, roomId);
    return null;
  }
  await applyDifference(deps, roomId, syncedOfRoom(room), wanted);
  await deps.chat.rooms.setSynced(groupId, roomId, wanted);
  return roomId;
}

async function syncRoom(deps: SyncDeps, groupId: string, roomId: string, held: Synced, wanted: Synced): Promise<string | null> {
  try {
    await applyDifference(deps, roomId, held, wanted);
  } catch (error) {
    if (!recoverable(error)) throw error;
    return recoverRoom(deps, groupId, roomId, wanted);
  }
  await deps.chat.rooms.setSynced(groupId, roomId, wanted);
  deps.log.info('room.synced', { group: groupId });
  return roomId;
}

export type RoomAsk = Readonly<{ groupId: string; members: readonly WantedMember[]; make: boolean }>;

async function syncedRoomOf(deps: SyncDeps, ask: RoomAsk, roomId: string, held: Synced, tries: number): Promise<string | null> {
  const wanted = wantedOf(ask.members, deps);
  if (sameSynced(held, wanted)) return roomId;
  const synced = await syncRoom(deps, ask.groupId, roomId, held, wanted);
  if (synced !== null || tries >= MAX_TRIES) return synced;
  return roomFor(deps, ask, tries + 1);
}

/** The group's room, up to date: its id, or null when it has none and `make` is false. */
export async function roomFor(deps: SyncDeps, ask: RoomAsk, tries = 1): Promise<string | null> {
  const row = await deps.chat.rooms.roomOf(ask.groupId);
  if (row !== null && row.roomId !== null) return syncedRoomOf(deps, ask, row.roomId, row.synced, tries);
  if (!ask.make) return null;
  const claim = await deps.chat.rooms.claim(ask.groupId, deps.now());
  if (claim.kind === 'busy') throw automatosBusy(ROOM_BEING_MADE_SECONDS);
  if (claim.kind === 'make') return makeRoom(deps, ask.groupId, wantedOf(ask.members, deps));
  return tries >= MAX_TRIES ? claim.roomId : roomFor(deps, ask, tries + 1);
}

/** The group's room, made if it has none; an AutomatosError when it could not be had. */
export async function madeRoomFor(deps: SyncDeps, ask: RoomAsk): Promise<string> {
  const roomId = await roomFor(deps, { ...ask, make: true });
  if (roomId === null) throw new AutomatosError('unreadable', null, 0);
  return roomId;
}
