// A room, worked out from its rows and the clock (docs/api.md, "Train together"). Pure: the store
// (store.ts) reads and writes, and everything that decides anything about a room is here, so a read, a
// write, Today, the live stream, a report and the job all answer alike.
//
// The clock ends a room, not the job: a row still says `waiting` or `going` for up to a minute after
// the room is over, and nothing reads that column but through `endedOf`.
//
// Who may see a room (`seesRoom`), in the one place it is decided:
// - someone in it, whoever they or another has blocked since;
// - else a member of its group, unless either of the two blocked the other: they and whoever opened it,
//   they and whoever has that person's place now (`byOf`), or they and whose workout it is (`wordsBy`: a
//   friend's, opened from the group's book, which the reader does not see there either).
// Who is in it is read by the store as current members whose delete all has not begun, in the order they
// joined, so leaving, being removed and deleting everything take a person out with no word from anyone.
// Whom a reader sees in it (`seenOf`): everyone but those either of the two blocked.

import type { Writer } from '../book/store.js';
import type { CheckInType } from '../scoring/person.js';
import {
  COUNTDOWN_MS,
  JOIN_LATE_MS,
  OVER_SHOWN_MS,
  ROOM_MS,
  WAITING_MS,
  type PersonState,
  type Progress,
  type RoomState,
  type TogetherView,
} from './schemas.js';

export type RoomPerson = Readonly<{
  memberId: string;
  displayName: string;
  /** The group may see that they trained: sharing check-ins, and not stepped back. */
  sharesCheckIns: boolean;
  state: PersonState;
  step: number;
  joinedAt: Date;
  beganAt: Date | null;
  pausedAt: Date | null;
  pausedMs: number;
  finishedAt: Date | null;
}>;

export type Room = Readonly<{
  id: string;
  groupId: string;
  /** Whoever opened it, in it still or not; null once their membership's row has gone. */
  openedBy: string | null;
  /** The workout is one of the library's: nobody's words. */
  fromLibrary: boolean;
  /** Whose workout it is when it is not the library's; null once their membership's row has gone. */
  wordsBy: string | null;
  title: string;
  /** The moves in the workout, rounds counted. */
  steps: number;
  writer: Writer | null;
  checkIn: CheckInType | null;
  openedAt: Date;
  startsAt: Date | null;
  /** When it was put down as over, or null while it has not been. */
  endedAt: Date | null;
  /** Who is in it, the one who joined first, first. */
  people: readonly RoomPerson[];
}>;

/** Who reads: their membership in the room's group, and every membership a block keeps from them. */
export type RoomViewer = Readonly<{ memberId: string; apart: ReadonlySet<string> }>;

const plus = (at: Date, ms: number): Date => new Date(at.getTime() + ms);
const latest = (dates: readonly Date[]): Date => new Date(Math.max(...dates.map((date) => date.getTime())));

/** When everyone still in a started room has finished or stopped and the time to join late is up; null while not. */
function finishedOf(room: Room, startsAt: Date): Date | null {
  const finished = room.people.flatMap((person) => (person.finishedAt === null ? [] : [person.finishedAt]));
  return finished.length < room.people.length ? null : latest([plus(startsAt, JOIN_LATE_MS), ...finished]);
}

/** When the room was over, or null while it is not: put down as over, nobody in it, nobody starting it in time, everyone finished, or its longest up. */
export function endedOf(room: Room, at: Date): Date | null {
  if (room.endedAt !== null) return room.endedAt;
  if (room.people.length === 0) return at;
  const { startsAt } = room;
  const longest = startsAt === null ? plus(room.openedAt, WAITING_MS) : plus(startsAt, ROOM_MS);
  const finished = startsAt === null ? null : finishedOf(room, startsAt);
  const ends = finished === null ? longest : new Date(Math.min(finished.getTime(), longest.getTime()));
  return at.getTime() >= ends.getTime() ? ends : null;
}

export function stateOf(room: Room, at: Date): RoomState {
  if (endedOf(room, at) !== null) return 'over';
  return room.startsAt === null ? 'waiting' : 'going';
}

/** Who may start it: whoever of those in it joined first, which is the one who opened it until they leave. */
export const byOf = (room: Room): RoomPerson | null => room.people[0] ?? null;

export const personIn = (room: Room, memberId: string): RoomPerson | null => room.people.find((one) => one.memberId === memberId) ?? null;

/** In the room and not done with it: what holds a person to one room at a time. */
export const isBusyIn = (room: Room, memberId: string): boolean => {
  const person = personIn(room, memberId);
  return person !== null && person.finishedAt === null;
};

/** Whether a member of the group may see the room at all (above). It says nothing of whether it is over. */
export function seesRoom(room: Room, viewer: RoomViewer): boolean {
  if (personIn(room, viewer.memberId) !== null) return true;
  const by = byOf(room);
  const keptApart = (memberId: string | null): boolean => memberId !== null && viewer.apart.has(memberId);
  return !keptApart(room.openedBy) && !keptApart(room.wordsBy) && !keptApart(by?.memberId ?? null);
}

/** What a write or a report by `{id}` finds: a room the viewer may see that is not over. */
export const isOpenTo = (room: Room, viewer: RoomViewer, at: Date): boolean => endedOf(room, at) === null && seesRoom(room, viewer);

/** Whether someone new may still join: before the start, and for ten minutes after it. */
export const takesMore = (room: Room, at: Date): boolean =>
  endedOf(room, at) === null && (room.startsAt === null || at.getTime() < plus(room.startsAt, JOIN_LATE_MS).getTime());

/** Whether the viewer reads the room now: they are in it, or could join it. GET /v1/together/current
 * answers only such a room while it is not over, and its stream is open to nobody else. */
export const readsRoom = (room: Room, viewer: RoomViewer, at: Date): boolean =>
  isOpenTo(room, viewer, at) && (personIn(room, viewer.memberId) !== null || takesMore(room, at));

/** A room the viewer was in when it ended in the last hour, once started: what the finish shows. */
export function isJustOver(room: Room, viewer: RoomViewer, at: Date): boolean {
  const endedAt = endedOf(room, at);
  if (endedAt === null || room.startsAt === null || personIn(room, viewer.memberId) === null) return false;
  return at.getTime() < plus(endedAt, OVER_SHOWN_MS).getTime();
}

const newest = (rooms: readonly Room[], when: (room: Room) => Date): Room | null =>
  [...rooms].sort((a, b) => when(b).getTime() - when(a).getTime())[0] ?? null;

/** The newest room the viewer could join now: none while they are busy in one anywhere. */
const joinableOf = (rooms: readonly Room[], viewer: RoomViewer, at: Date, busy: boolean): Room | null =>
  busy ? null : newest(rooms.filter((room) => personIn(room, viewer.memberId) === null && readsRoom(room, viewer, at)), (room) => room.openedAt);

const joinedAtOf = (viewer: RoomViewer) => (room: Room): Date => personIn(room, viewer.memberId)?.joinedAt ?? room.openedAt;

/** The group's room for the viewer (GET /v1/together/current): the one they are in, the one they are busy
 * in first, so one they have finished stays theirs, for who did it, until it is over, they leave it or they
 * are in another; else the newest they could join; else one they were in that has just ended. */
export function currentOf(rooms: readonly Room[], viewer: RoomViewer, at: Date, busy: boolean): Room | null {
  const mine = rooms.filter((room) => personIn(room, viewer.memberId) !== null && readsRoom(room, viewer, at));
  const training = mine.filter((room) => isBusyIn(room, viewer.memberId));
  return (
    newest(training, joinedAtOf(viewer)) ??
    newest(mine, joinedAtOf(viewer)) ??
    joinableOf(rooms, viewer, at, busy) ??
    newest(rooms.filter((room) => isJustOver(room, viewer, at)), (room) => endedOf(room, at) ?? at)
  );
}

/** Today's room for the viewer: the one they are busy in, else the newest they could join. */
export function todayRoomOf(rooms: readonly Room[], viewer: RoomViewer, at: Date, busy: boolean): Room | null {
  const training = rooms.filter((room) => endedOf(room, at) === null && isBusyIn(room, viewer.memberId));
  return newest(training, joinedAtOf(viewer)) ?? joinableOf(rooms, viewer, at, busy);
}

const MINUTE_MS = 60_000;
const LONGEST_MINUTES = ROOM_MS / MINUTE_MS;

/** The whole minutes a person took, less the time paused; null unless they are done. */
function minutesOf(person: RoomPerson): number | null {
  if (person.state !== 'done' || person.finishedAt === null) return null;
  const took = person.finishedAt.getTime() - (person.beganAt ?? person.finishedAt).getTime() - person.pausedMs;
  return Math.min(LONGEST_MINUTES, Math.max(0, Math.floor(took / MINUTE_MS)));
}

/** What the viewer sees of the room but its workout: who may start it and who is in it, less those either of the two blocked. */
export function seenOf(room: Room, viewer: RoomViewer, at: Date): Pick<TogetherView, 'state' | 'by' | 'startsAt' | 'people'> {
  const refOf = (person: RoomPerson) => ({ memberId: person.memberId, displayName: person.displayName, you: person.memberId === viewer.memberId });
  const by = byOf(room);
  return {
    state: stateOf(room, at),
    by: by === null || viewer.apart.has(by.memberId) ? null : refOf(by),
    startsAt: room.startsAt?.toISOString() ?? null,
    people: room.people
      .filter((person) => !viewer.apart.has(person.memberId))
      .map((person) => ({ member: refOf(person), state: person.state, step: person.step, steps: room.steps, minutes: minutesOf(person) })),
  };
}

/** Everything the viewer sees that can change, as one text: two that differ are a change they would see. */
export const printOf = (room: Room, viewer: RoomViewer, at: Date): string => JSON.stringify(seenOf(room, viewer, at));

/** When a start asked for at `at` begins. */
export const startOf = (at: Date): Date => plus(at, COUNTDOWN_MS);

/** When someone joining at `at` begins: with the rest, or at once when they are late; null before the start. */
export const beginsOf = (room: Room, at: Date): Date | null => (room.startsAt === null ? null : latest([at, room.startsAt]));

/** When someone joining at `at` joined, kept after everyone in it, so two servers' clocks never put them before. */
export function joinsAtOf(room: Room, at: Date): Date {
  const last = room.people.at(-1);
  return last === undefined ? at : latest([at, plus(last.joinedAt, 1)]);
}

/** What ends a person's workout, for good. */
export const isLast = (state: Progress['state']): boolean => state === 'done' || state === 'stopped';

/** The pause a person is in after saying `state` at `at`, and all their time paused before it. */
function pauseAfter(person: RoomPerson, state: Progress['state'], at: Date): Pick<RoomPerson, 'pausedAt' | 'pausedMs'> {
  if (state === 'paused') return { pausedAt: person.pausedAt ?? at, pausedMs: person.pausedMs };
  const pausedFor = person.pausedAt === null ? 0 : Math.max(0, at.getTime() - person.pausedAt.getTime());
  return { pausedAt: null, pausedMs: person.pausedMs + pausedFor };
}

/** The person after what their phone says at `at`; the same person when it changes nothing: before the start, and once they have finished. */
export function progressed(room: Room, person: RoomPerson, { state, step }: Progress, at: Date): RoomPerson {
  if (room.startsAt === null || at.getTime() < room.startsAt.getTime() || person.finishedAt !== null) return person;
  if (person.state === state && person.step === step) return person;
  return { ...person, state, step, ...pauseAfter(person, state, at), finishedAt: isLast(state) ? at : null };
}

/** Whom the chat's line names: who finished, in the order they did, less those who keep check-ins private. */
export function lineNamesOf(room: Room): string[] {
  return room.people
    .filter((person) => person.state === 'done' && person.sharesCheckIns)
    .sort((a, b) => (a.finishedAt?.getTime() ?? 0) - (b.finishedAt?.getTime() ?? 0))
    .map((person) => person.memberId);
}

/** Whether the chat's line may still give the workout's title: a person's goes with them when they delete everything. */
export const hasTitle = (room: Room): boolean => room.fromLibrary || room.wordsBy !== null;
