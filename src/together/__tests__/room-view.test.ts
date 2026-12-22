// Who is drawn and in what order, what a phone may do with a room, and when its player begins.

import { describe, expect, it } from 'vitest';

import examples from '../../../server/contract/together.json';
import { ApiError } from '../../api/errors';
import { WorkoutSchema } from '../../book/content';
import { startPlayer } from '../../workouts/player';
import { finishersOf, stillGoing } from '../finishers';
import { newLink, liveLink, LINK_MOST_MS, LinkSchema, type RoomLink } from '../link';
import {
  beginOf,
  canLeave,
  canStart,
  finishedWords,
  JOIN_LATE_MS,
  marksOf,
  phaseOf,
  ROOM_MOST_MS,
  roomRefusalWords,
  todayWords,
} from '../room-view';
import { statusWords, writerWords } from '../room-words';
import { RoomSchema, TogetherTodaySchema, type Room } from '../schemas';
import { ROOM_COPY } from '../strings';

const room = (name: keyof typeof examples.rooms): Room => RoomSchema.parse(examples.rooms[name]);
const waiting = room('waiting');
const counting = room('countingDown');
const going = room('going');
const over = room('over');
const STARTS = Date.parse(going.startsAt ?? '');
/** The phone runs ten minutes ahead of the server. */
const OFFSET = -10 * 60_000;
const local = (server: number) => server - OFFSET;

const link: RoomLink = newLink(
  { roomId: waiting.id, groupId: 'g', replaces: null, mine: null },
  1_000,
);
const without = (from: Room): Room => ({
  ...from,
  people: from.people.filter((person) => !person.member.you),
});
const workout = WorkoutSchema.parse(examples.rooms.waiting.content);
const other = startPlayer({ itemId: null, type: 'strength', workout, now: 500 });

describe('the people drawn', () => {
  it('are in the order they joined, each with how far', () => {
    expect(marksOf(going, null).map((mark) => [mark.name, mark.words, mark.done])).toEqual([
      ['Tom', '6 of 12', false],
      ['You', '4 of 12', false],
      ['Bob', 'Done', true],
      ['Sam', 'In', false],
    ]);
  });

  it('takes the person’s own from their player, until the server has their end', () => {
    const own = { state: 'going', step: 7 } as const;
    expect(marksOf(going, own)[1]?.words).toBe('7 of 12');
    expect(marksOf(over, own)[1]?.words).toBe('Done');
  });

  it('says the others are last known with no signal, and who has finished', () => {
    const stale = marksOf(going, null, true);
    expect(stale[0]?.said).toBe('Tom, move 6 of 12, last known');
    expect(stale[1]?.said).toBe('You, paused on move 4 of 12');
    expect(finishedWords(stale)).toBe('Bob has finished');
    expect(finishedWords(marksOf(waiting, null))).toBeNull();
  });

  it('names who did it with their minutes, and who is still going', () => {
    expect(finishersOf(over).map((each) => [each.name, each.minutes])).toEqual([
      ['Tom', '21 min'],
      ['You', '23 min'],
    ]);
    expect(stillGoing(going)).toBe('Tom');
    expect(stillGoing(over)).toBeNull();
  });
});

describe('what this phone may do', () => {
  it('joins while waiting and for ten minutes after the start', () => {
    expect(phaseOf(without(waiting), OFFSET, 0)).toBe('joinable');
    expect(phaseOf(without(going), OFFSET, local(STARTS + JOIN_LATE_MS))).toBe('joinable');
    expect(phaseOf(without(going), OFFSET, local(STARTS + JOIN_LATE_MS + 1))).toBe('too_late');
  });

  it('counts down on the server’s clock, then goes', () => {
    expect(phaseOf(counting, OFFSET, local(STARTS - 1))).toBe('countdown');
    expect(phaseOf(counting, OFFSET, local(STARTS))).toBe('going');
    expect(phaseOf(over, OFFSET, 0)).toBe('over');
  });

  it('starts it for everyone only when the person is who may', () => {
    expect(canStart(waiting)).toBe(false);
    expect(canStart({ ...waiting, by: { memberId: 'm', displayName: 'Ann', you: true } })).toBe(
      true,
    );
    expect(canStart(room('ownWords'))).toBe(false);
  });

  it('offers to leave only while in a room that goes on, before the person’s end', () => {
    expect(canLeave(waiting)).toBe(true);
    expect(canLeave(without(waiting))).toBe(false);
    expect(canLeave(over)).toBe(false);
  });
});

describe('when the player begins', () => {
  const begin = (from: Room, now: number, change: Partial<RoomLink> = {}, player = null) =>
    beginOf({ room: from, link: { ...link, ...change }, player, offset: OFFSET, now });

  it('waits for the start, then begins at it', () => {
    expect(begin(counting, local(STARTS - 2_000))).toEqual({
      kind: 'wait',
      startsLocal: local(STARTS),
    });
    expect(begin(counting, local(STARTS + 100))).toEqual({ kind: 'begin', at: local(STARTS) });
  });

  it('begins from the first move now for a phone that comes back after five minutes', () => {
    const now = local(STARTS + 5 * 60_000);
    expect(begin(going, now)).toEqual({ kind: 'begin', at: now });
  });

  it('comes back to the player already begun, never a second one', () => {
    const now = local(STARTS + 5 * 60_000);
    const kept = beginOf({
      room: going,
      link: { ...link, startedAt: other.startedAt },
      player: other,
      offset: OFFSET,
      now,
    });
    expect(kept).toEqual({ kind: 'running' });
    expect(begin(going, now, { startedAt: 9 })).toEqual({ kind: 'put_away' });
    const done = { state: 'done', step: 12 } as const;
    expect(begin(going, now, { startedAt: 9, last: done })).toEqual({ kind: 'finished' });
  });

  it('asks before putting away a workout the person did not agree to', () => {
    const input = { room: going, offset: OFFSET, now: local(STARTS), player: other };
    expect(beginOf({ ...input, link }).kind).toBe('ask');
    expect(beginOf({ ...input, link: { ...link, replaces: other.startedAt } }).kind).toBe('begin');
  });

  it('begins nothing in a room waiting, over, not joined, or long gone', () => {
    expect(begin(waiting, 0)).toEqual({ kind: 'none' });
    expect(begin(over, local(STARTS))).toEqual({ kind: 'none' });
    expect(begin(without(going), local(STARTS))).toEqual({ kind: 'none' });
    expect(begin(going, local(STARTS + ROOM_MOST_MS + 1))).toEqual({ kind: 'none' });
    expect(begin({ ...going, content: null }, local(STARTS))).toEqual({ kind: 'none' });
    expect(begin(going, local(STARTS), { roomId: 'another' })).toEqual({ kind: 'none' });
  });
});

describe('the words', () => {
  it('has each refusal its own', () => {
    const refusal = (code: string) => roomRefusalWords(new ApiError('conflict', { code }));
    const codes = ['too_late', 'already_open', 'not_found', 'item_not_found', 'no_group'];
    expect(new Set(codes.map(refusal)).size).toBe(codes.length);
    expect(refusal('too_late')).toContain('ten minutes');
  });

  it('says who started the room on Today', () => {
    const today = examples.today.flatMap((each) =>
      each === null ? [] : [TogetherTodaySchema.parse(each)],
    );
    expect(today.map(todayWords)).toEqual([
      'Tom is about to start Full body 20. Join in?',
      'Full body 20 has started. Join in?',
    ]);
    const mine = { memberId: 'm', displayName: 'Ann', you: true };
    expect(todayWords({ id: 'r', by: mine, title: null, state: 'waiting' })).toBe(
      'Your room for a workout is open.',
    );
  });

  it('says where the room has got to, and who wrote the workout', () => {
    expect(statusWords(waiting, 'joinable', 'none')).toBe('Waiting for Tom to start it.');
    expect(statusWords(going, 'going', 'put_away')).toBe(ROOM_COPY.putAway);
    expect(statusWords(going, 'ended_mine', 'put_away')).toBe(ROOM_COPY.finishedIt);
    expect(statusWords(going, 'too_late', 'none')).toBe(ROOM_COPY.tooLate);
    expect(writerWords(waiting)).toBe('Written by AI · Trainer');
    expect(writerWords(room('ownWords'))).toBeNull();
  });
});

describe('the room kept on the phone', () => {
  it('is read back after a restart, and forgotten once no room can be that old', () => {
    expect(LinkSchema.parse(JSON.parse(JSON.stringify(link)))).toEqual(link);
    expect(liveLink(link, link.joinedAt + LINK_MOST_MS)).toBe(link);
    expect(liveLink(link, link.joinedAt + LINK_MOST_MS + 1)).toBeNull();
  });
});
