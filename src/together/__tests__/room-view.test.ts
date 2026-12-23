// Who is drawn and in what order, what a phone may do with a room, and when its player begins.

import { describe, expect, it, vi } from 'vitest';

import examples from '../../../server/contract/together.json';
import { ApiError } from '../../api/errors';
import { WorkoutSchema } from '../../book/content';
import { startPlayer } from '../../workouts/player';
import { finishersOf, stillGoing } from '../finishers';
import { keptWhileLive, newLink, liveLink, LINK_MOST_MS, LinkSchema, type RoomLink } from '../link';
import {
  adopts,
  beginOf,
  canLeave,
  canStart,
  closedToJoin,
  finishedWords,
  JOIN_LATE_MS,
  keysOf,
  lastRead,
  marksOf,
  newerOf,
  phaseOf,
  readSoFar,
  ROOM_MOST_MS,
  roomRefusalWords,
  todayWords,
} from '../room-view';
import { roomParams, roomPath } from '../path';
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

describe('the keys at the foot', () => {
  const none = { join: false, start: false, now: false, back: false };

  it('offers Join to one who is not in, and Start to the one who may', () => {
    expect(keysOf(without(waiting), 'joinable', 'none')).toEqual({ ...none, join: true });
    const mine = { ...waiting, by: { memberId: 'm', displayName: 'Ann', you: true } };
    expect(keysOf(mine, 'waiting', 'none')).toEqual({ ...none, start: true });
    expect(keysOf(waiting, 'waiting', 'none')).toEqual(none);
  });

  it('offers the way back to a workout begun, and to begin one held for another', () => {
    expect(keysOf(going, 'going', 'running')).toEqual({ ...none, back: true });
    expect(keysOf(going, 'going', 'ask')).toEqual({ ...none, now: true });
  });

  it('offers nobody a workout that cannot be shown', () => {
    expect(keysOf({ ...without(waiting), content: null }, 'joinable', 'none')).toEqual(none);
  });
});

describe('what a screen has read', () => {
  it('takes “no room” from before it asked as not read yet', () => {
    expect(readSoFar(null, false)).toBeUndefined();
    expect(readSoFar(null, true)).toBeNull();
    expect(readSoFar(going, false)).toBe(going);
    expect(readSoFar(undefined, true)).toBeUndefined();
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
    expect(today.map((each) => todayWords(each))).toEqual([
      'Tom is about to start Full body 20. Join in?',
      'Full body 20 has started. Join in?',
    ]);
    const mine = { memberId: 'm', displayName: 'Ann', you: true };
    expect(todayWords({ id: 'r', by: mine, title: null, state: 'waiting' })).toBe(
      'Your room for a workout is open.',
    );
  });

  it('does not ask a person already in the room to join it', () => {
    const tom = { memberId: 'm', displayName: 'Tom', you: false };
    const open = { id: 'r', by: tom, title: 'Full body 20', state: 'waiting' } as const;
    expect(todayWords(open, true)).toBe('You’re in the room for Full body 20.');
  });

  it('says where the room has got to, and who wrote the workout', () => {
    expect(statusWords(waiting, 'joinable', 'none')).toBe('Waiting for Tom to start it.');
    expect(statusWords(going, 'going', 'put_away')).toBe(ROOM_COPY.putAway);
    expect(statusWords(going, 'ended_mine', 'put_away')).toBe(ROOM_COPY.finishedIt);
    expect(statusWords(going, 'too_late', 'none')).toBe(ROOM_COPY.tooLate);
    const stopped: Room = {
      ...going,
      people: going.people.map((person) =>
        person.member.you ? { ...person, state: 'stopped' } : person,
      ),
    };
    expect(statusWords(stopped, 'ended_mine', 'put_away')).toBe(ROOM_COPY.stoppedIt);
    expect(writerWords(waiting)).toBe('Written by AI · Trainer');
    expect(writerWords(room('ownWords'))).toBeNull();
  });
});

describe('a room taken up by the phone', () => {
  it('is one the server has the person in and on their way, that the phone does not hold', () => {
    expect(adopts(going, null)).toBe(true);
    expect(adopts(going, { ...link, roomId: 'another' })).toBe(true);
    expect(adopts(going, { ...link, roomId: going.id })).toBe(false);
    expect(adopts(without(going), null)).toBe(false);
    expect(adopts(over, null)).toBe(false);
  });

  it('never takes the place of a room under way once the person has finished this one', () => {
    const finished: Room = {
      ...going,
      people: going.people.map((person) =>
        person.member.you ? { ...person, state: 'done', minutes: 12 } : person,
      ),
    };
    expect(adopts(finished, { ...link, roomId: 'the one running' })).toBe(false);
  });
});

describe('the newer room Today named', () => {
  it('is offered to someone at their own end of the one the server answers', () => {
    expect(newerOf(going, 'ended_mine', 'newer')).toBe('newer');
  });

  it('is not while they are still in this one, nor when it is this one, nor with none named', () => {
    expect(newerOf(going, 'going', 'newer')).toBeNull();
    expect(newerOf(going, 'over', 'newer')).toBeNull();
    expect(newerOf(going, 'ended_mine', going.id)).toBeNull();
    expect(newerOf(going, 'ended_mine', null)).toBeNull();
  });

  it('is no longer once joining it was answered that it has closed', () => {
    expect(newerOf(going, 'ended_mine', 'newer', 'newer')).toBeNull();
    expect(newerOf(going, 'ended_mine', 'newer', 'another')).toBe('newer');
  });

  it.each([
    ['not_found', true],
    ['too_late', true],
    ['rate_limited', false],
  ])('a join answered %s closes it: %s', (code, closed) => {
    expect(closedToJoin(new ApiError('conflict', { code }))).toBe(closed);
    expect(closedToJoin(new Error('no signal'))).toBe(false);
  });

  it('is in the page’s address, and read back from it', () => {
    expect(roomPath('g 1')).toBe('/together?group=g%201');
    expect(roomPath('g', 'r')).toBe('/together?group=g&room=r');
    expect(roomParams({ group: 'g', room: 'r' })).toEqual({ group: 'g', asked: 'r' });
    expect(roomParams({ group: ['g'], room: '' })).toEqual({ group: null, asked: null });
  });
});

describe('a room that ends while its workout is under way', () => {
  it('stays as it was last read, when there is none or a newer one in its place', () => {
    expect(lastRead(going, null, going.id)).toBe(going);
    expect(lastRead(going, undefined, going.id)).toBe(going);
    expect(lastRead(going, { ...waiting, id: 'newer' }, going.id)).toBe(going);
  });

  it('shows its end when the read says it is over', () => {
    expect(lastRead(going, over, over.id)).toBe(over);
  });

  it('never shows another room’s people', () => {
    expect(lastRead(null, going, 'another')).toBeNull();
    expect(lastRead(going, null, 'another')).toBeNull();
  });
});

describe('what a call leaves on the phone', () => {
  it('keeps the answer while the session is the one it was asked in', async () => {
    const keep = vi.fn();
    expect(
      await keptWhileLive(
        () => true,
        async () => 'room',
        keep,
      ),
    ).toBe(true);
    expect(keep).toHaveBeenCalledWith('room');
  });

  it('keeps nothing when the person left while it was on its way', async () => {
    let live = true;
    const keep = vi.fn();
    const call = async () => {
      live = false;
      return 'room';
    };
    expect(await keptWhileLive(() => live, call, keep)).toBe(false);
    expect(keep).not.toHaveBeenCalled();
  });
});

describe('the room kept on the phone', () => {
  it('is read back after a restart, and forgotten once no room can be that old', () => {
    expect(LinkSchema.parse(JSON.parse(JSON.stringify(link)))).toEqual(link);
    expect(liveLink(link, link.joinedAt + LINK_MOST_MS)).toBe(link);
    expect(liveLink(link, link.joinedAt + LINK_MOST_MS + 1)).toBeNull();
  });
});
