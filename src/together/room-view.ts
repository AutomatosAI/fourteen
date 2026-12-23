// What a room shows, and what this phone may do with it (docs/api.md, "Train together"): who is
// drawn, in the order the server has them (the order they joined), how far each is in words, the
// part of the room this person is at, and whether their player should begin. The person's own mark
// is read from their own player, which is ahead of the server's word of them. Pure: every moment is
// handed in, on the phone's clock.

import { isApiError, userMessage } from '../api/errors';
import { initialOf, listInWords } from '../lib/words';
import type { Player } from '../workouts/player';
import { beginAt, onPhoneClock } from './clock';
import type { RoomLink } from './link';
import type { Progress, Room, RoomPerson, TogetherToday } from './schemas';
import { MARK_COPY, ROOM_COPY, ROOM_REFUSALS, TODAY_ROOM_COPY } from './strings';

/** No room goes on longer than this after its start. */
export const ROOM_MOST_MS = 3 * 60 * 60_000;
/** Joining is open this long after the start. */
export const JOIN_LATE_MS = 10 * 60_000;

export type Mark = Readonly<{
  key: string;
  name: string;
  you: boolean;
  initial: string;
  /** The circle is filled. */
  done: boolean;
  words: string;
  said: string;
}>;

type Shown = Pick<RoomPerson, 'state' | 'step' | 'steps' | 'minutes'>;

function markWords({ state, step, steps }: Shown): Readonly<{ words: string; said: string }> {
  switch (state) {
    case 'done':
      return { words: MARK_COPY.done, said: MARK_COPY.saidDone };
    case 'stopped':
      return { words: MARK_COPY.stopped, said: MARK_COPY.saidStopped };
    case 'in':
      return { words: MARK_COPY.notStarted, said: MARK_COPY.saidWaiting };
    case 'paused':
      return { words: MARK_COPY.steps(step, steps), said: MARK_COPY.saidPaused(step, steps) };
    default:
      return { words: MARK_COPY.steps(step, steps), said: MARK_COPY.saidMove(step, steps) };
  }
}

export function nameOf(person: RoomPerson): string {
  return person.member.you ? ROOM_COPY.you : person.member.displayName;
}

/** `own`: what this phone's player says of the person; `stale`: the others are last known. */
export function marksOf(room: Room, own: Progress | null, stale = false): readonly Mark[] {
  return room.people.map((person) => {
    const { you, memberId, displayName } = person.member;
    // the server's end of them stands: nothing changes it
    const ended = person.state === 'done' || person.state === 'stopped';
    const shown: Shown = you && own !== null && !ended ? { ...person, ...own } : person;
    const { words, said } = markWords(shown);
    const name = nameOf(person);
    const last = stale && !you ? `, ${MARK_COPY.saidStale}` : '';
    return {
      key: memberId,
      name,
      you,
      initial: initialOf(displayName),
      done: shown.state === 'done',
      words,
      said: `${MARK_COPY.said(name, said)}${last}`,
    };
  });
}

/** "Bob has finished", of the others; null while none has. */
export function finishedWords(marks: readonly Mark[]): string | null {
  const names = marks.filter((mark) => mark.done && !mark.you).map((mark) => mark.name);
  return names.length === 0 ? null : MARK_COPY.finished(listInWords(names), names.length);
}

/**
 * The room a workout is done in, as the latest read has it, else as it was last read: one that has
 * ended and gone, or given way to a newer one, stays. Never another room's people.
 */
export function lastRead(
  kept: Room | null,
  read: Room | null | undefined,
  roomId: string,
): Room | null {
  if (read && read.id === roomId) return read;
  return kept?.id === roomId ? kept : null;
}

export const mineIn = (room: Room): RoomPerson | null =>
  room.people.find((person) => person.member.you) ?? null;

export type Phase =
  | 'joinable'
  | 'too_late'
  | 'waiting'
  | 'countdown'
  | 'going'
  /** The person has finished or stopped; the room goes on. */
  | 'ended_mine'
  | 'over';

export function phaseOf(room: Room, offset: number, now: number): Phase {
  if (room.state === 'over') return 'over';
  const mine = mineIn(room);
  const startsLocal = room.startsAt === null ? null : onPhoneClock(room.startsAt, offset);
  if (mine === null) {
    return startsLocal !== null && now - startsLocal > JOIN_LATE_MS ? 'too_late' : 'joinable';
  }
  if (mine.state === 'done' || mine.state === 'stopped') return 'ended_mine';
  if (startsLocal === null) return 'waiting';
  return startsLocal > now ? 'countdown' : 'going';
}

export const canStart = (room: Room): boolean =>
  room.state === 'waiting' && room.by?.you === true && mineIn(room) !== null;

/** Leaving is offered while the person is in a room that goes on and has not reached their end. */
export function canLeave(room: Room): boolean {
  const mine = mineIn(room);
  return (
    room.state !== 'over' && mine !== null && mine.state !== 'done' && mine.state !== 'stopped'
  );
}

/**
 * The newer room Today named (`asked`), for someone at their own end of this one: the server answers
 * the one they finished until they join another (docs/api.md), so the page offers it, until a join of
 * it is answered that it has closed (`gone`).
 */
export function newerOf(
  room: Room,
  phase: Phase,
  asked: string | null,
  gone: string | null = null,
): string | null {
  return phase === 'ended_mine' && asked !== room.id && asked !== gone ? asked : null;
}

/** The keys at the foot of the room's page: none for a workout that cannot be shown. */
export function keysOf(room: Room, phase: Phase, begin: Begin['kind']) {
  const shown = room.content !== null;
  return {
    join: shown && phase === 'joinable',
    start: shown && canStart(room),
    /** Begin it now, over the workout under way. */
    now: begin === 'ask',
    /** Back to the workout this room began. */
    back: begin === 'running',
  };
}

/** A read's room; a "no room" from before this screen asked may be out of date, so not read yet. */
export function readSoFar(kept: Room | null | undefined, asked: boolean): Room | null | undefined {
  return kept === null && !asked ? undefined : kept;
}

/**
 * The server has this person in it, still on their way, and the phone does not hold it: another
 * launch joined it. One they have finished never takes the place of a room still under way.
 */
export const adopts = (room: Room, link: RoomLink | null): boolean =>
  canLeave(room) && link?.roomId !== room.id;

export type Begin =
  /** Not this phone's to begin: not in it, not started, or already at its end. */
  | Readonly<{ kind: 'none' }>
  | Readonly<{ kind: 'wait'; startsLocal: number }>
  | Readonly<{ kind: 'begin'; at: number }>
  /** Another workout is under way that the person has not agreed to put away. */
  | Readonly<{ kind: 'ask'; other: Player }>
  /** This room's player is on the phone. */
  | Readonly<{ kind: 'running' }>
  /** It was begun and run to its end, and has been dealt with on the phone. */
  | Readonly<{ kind: 'finished' }>
  /** It was begun, and put away before its end. */
  | Readonly<{ kind: 'put_away' }>;

export type BeginInput = Readonly<{
  room: Room;
  link: RoomLink | null;
  player: Player | null;
  offset: number;
  now: number;
}>;

const NOT_TO_BEGIN: Begin = Object.freeze({ kind: 'none' });

/** Where a room that has started has got to for this phone, before its own player has begun. */
function beginNow(input: BeginInput, link: RoomLink, phase: 'countdown' | 'going'): Begin {
  const { room, player, offset, now } = input;
  const startsLocal = onPhoneClock(room.startsAt ?? room.now, offset);
  // an old read of a room that has ended since starts nothing
  if (now - startsLocal > ROOM_MOST_MS) return NOT_TO_BEGIN;
  if (phase === 'countdown') return { kind: 'wait', startsLocal };
  if (player !== null && player.startedAt !== link.replaces) return { kind: 'ask', other: player };
  return { kind: 'begin', at: beginAt(startsLocal, now) };
}

/** What became of the room's player, once it has been begun on this phone. */
function begun(startedAt: number, link: RoomLink, player: Player | null): Begin {
  if (player?.startedAt === startedAt) return { kind: 'running' };
  return { kind: link.last?.state === 'done' ? 'finished' : 'put_away' };
}

export function beginOf(input: BeginInput): Begin {
  const { room, link, player, offset, now } = input;
  if (link === null || link.roomId !== room.id) return NOT_TO_BEGIN;
  if (link.startedAt !== null) return begun(link.startedAt, link, player);
  const phase = phaseOf(room, offset, now);
  if (phase !== 'countdown' && phase !== 'going') return NOT_TO_BEGIN;
  return room.content === null ? NOT_TO_BEGIN : beginNow(input, link, phase);
}

/** The server's own code for a refusal. */
export const roomRefusalCode = (error: unknown): string | undefined =>
  isApiError(error) ? error.code : undefined;

/** A join answered that the room has closed to them: asking again would say the same. */
export const closedToJoin = (error: unknown): boolean =>
  ['not_found', 'too_late'].includes(roomRefusalCode(error) ?? '');

/** A refusal in words. */
export function roomRefusalWords(error: unknown): string {
  const code = roomRefusalCode(error);
  return (code === undefined ? undefined : ROOM_REFUSALS[code]) ?? userMessage(error);
}

/** Today's line about the group's room; `inIt` once this phone is in it. */
export function todayWords(room: TogetherToday, inIt = false): string {
  const workout = room.title ?? TODAY_ROOM_COPY.aWorkout;
  if (room.by?.you) return TODAY_ROOM_COPY.yours(workout);
  if (inIt) return TODAY_ROOM_COPY.inIt(workout);
  const name = room.by?.displayName;
  if (room.state === 'waiting') {
    return name === undefined
      ? TODAY_ROOM_COPY.waitingSomeone(workout)
      : TODAY_ROOM_COPY.waiting(name, workout);
  }
  return name === undefined
    ? TODAY_ROOM_COPY.goingSomeone(workout)
    : TODAY_ROOM_COPY.going(name, workout);
}
