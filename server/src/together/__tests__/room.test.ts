// A room worked out from its rows and the clock (together/room.ts): each time limit a moment before and at
// it, who may see a room and whom in it, which one a person is given, and what a phone's word changes.

import { describe, expect, it } from 'vitest';

import {
  beginsOf,
  byOf,
  currentOf,
  endedOf,
  isJustOver,
  isOpenTo,
  joinsAtOf,
  lineNamesOf,
  printOf,
  progressed,
  seenOf,
  seesRoom,
  startOf,
  stateOf,
  takesMore,
  todayRoomOf,
  type Room,
  type RoomPerson,
  type RoomViewer,
} from '../room.js';

const OPENED = new Date('2027-02-01T18:00:00.000Z');
const STARTS = new Date('2027-02-01T18:03:05.000Z');
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const after = (from: Date, ms: number): Date => new Date(from.getTime() + ms);

const person = (memberId: string, part: Partial<RoomPerson> = {}): RoomPerson => ({
  memberId,
  displayName: memberId.toUpperCase(),
  sharesCheckIns: true,
  state: 'in',
  step: 0,
  joinedAt: OPENED,
  beganAt: null,
  pausedAt: null,
  pausedMs: 0,
  finishedAt: null,
  ...part,
});
const finished = (memberId: string, at: Date, state: 'done' | 'stopped' = 'done', part: Partial<RoomPerson> = {}): RoomPerson =>
  person(memberId, { state, step: 12, beganAt: STARTS, finishedAt: at, ...part });

const waiting = (part: Partial<Room> = {}): Room => ({
  id: 'room',
  groupId: 'group',
  openedBy: 'tom',
  fromLibrary: true,
  wordsBy: null,
  title: 'Full body 20',
  steps: 12,
  writer: 'trainer',
  checkIn: 'strength',
  openedAt: OPENED,
  startsAt: null,
  endedAt: null,
  people: [person('tom'), person('ann', { joinedAt: after(OPENED, SECOND) })],
  ...part,
});
const going = (people: readonly RoomPerson[], part: Partial<Room> = {}): Room => waiting({ startsAt: STARTS, people, ...part });
const reader = (memberId: string, ...apart: string[]): RoomViewer => ({ memberId, apart: new Set(apart) });

describe('when a room is over', () => {
  it('15 minutes after it was opened when nobody started it, and not a moment before', () => {
    expect(endedOf(waiting(), after(OPENED, 15 * MINUTE - 1))).toBeNull();
    expect(endedOf(waiting(), after(OPENED, 15 * MINUTE))).toEqual(after(OPENED, 15 * MINUTE));
    expect(stateOf(waiting(), after(OPENED, 15 * MINUTE - 1))).toBe('waiting');
    expect(stateOf(waiting(), after(OPENED, 2 * HOUR))).toBe('over');
  });

  it('3 hours after it began, whatever anyone says, and not a moment before', () => {
    const room = going([person('tom', { state: 'going' }), finished('ann', after(STARTS, 20 * MINUTE))]);
    expect(stateOf(room, after(STARTS, 3 * HOUR - 1))).toBe('going');
    expect(endedOf(room, after(STARTS, 4 * HOUR))).toEqual(after(STARTS, 3 * HOUR));
  });

  it('when everyone has finished or stopped, but not before the ten minutes to join late are up', () => {
    const early = going([finished('tom', after(STARTS, 5 * MINUTE)), finished('ann', after(STARTS, 6 * MINUTE), 'stopped')]);
    expect(endedOf(early, after(STARTS, 10 * MINUTE - 1))).toBeNull();
    expect(endedOf(early, after(STARTS, 30 * MINUTE))).toEqual(after(STARTS, 10 * MINUTE));
    const late = going([finished('tom', after(STARTS, 25 * MINUTE)), finished('ann', after(STARTS, 21 * MINUTE))]);
    expect(endedOf(late, after(STARTS, 40 * MINUTE))).toEqual(after(STARTS, 25 * MINUTE));
    expect(endedOf(going([finished('tom', after(STARTS, 25 * MINUTE)), person('ann')]), after(STARTS, 40 * MINUTE))).toBeNull();
  });

  it('at once when nobody is left in it, started or not', () => {
    expect(stateOf(waiting({ people: [] }), after(OPENED, SECOND))).toBe('over');
    expect(stateOf(going([]), after(STARTS, SECOND))).toBe('over');
  });

  it('is going from the moment the start is asked for, five seconds before everyone begins', () => {
    expect(startOf(OPENED)).toEqual(after(OPENED, 5 * SECOND));
    expect(stateOf(going([person('tom')]), after(STARTS, -5 * SECOND))).toBe('going');
  });
});

describe('who may still join, and when they begin', () => {
  it('anyone before the start and for ten minutes after it, and not at ten', () => {
    const room = going([person('tom', { state: 'going' })]);
    expect(takesMore(waiting(), after(OPENED, 14 * MINUTE))).toBe(true);
    expect(takesMore(room, after(STARTS, 10 * MINUTE - 1))).toBe(true);
    expect(takesMore(room, after(STARTS, 10 * MINUTE))).toBe(false);
  });

  it('with the rest in the countdown, at once when late, and after everyone in it whatever a clock says', () => {
    expect(beginsOf(waiting(), OPENED)).toBeNull();
    expect(beginsOf(going([]), after(STARTS, -2 * SECOND))).toEqual(STARTS);
    expect(beginsOf(going([]), after(STARTS, 4 * MINUTE))).toEqual(after(STARTS, 4 * MINUTE));
    expect(joinsAtOf(waiting(), after(OPENED, -SECOND))).toEqual(after(OPENED, SECOND + 1));
    expect(joinsAtOf(waiting(), after(OPENED, MINUTE))).toEqual(after(OPENED, MINUTE));
  });
});

describe('who sees a room, and whom in it', () => {
  it('the group does, but nobody kept apart from the one who opened it or the one in their place', () => {
    const ann = person('ann', { joinedAt: after(OPENED, SECOND) });
    const opener = waiting();
    const passedOn = waiting({ people: [ann] });
    expect(seesRoom(opener, reader('bob'))).toBe(true);
    expect(seesRoom(opener, reader('bob', 'tom'))).toBe(false);
    expect(seesRoom(opener, reader('bob', 'ann'))).toBe(true);
    expect(byOf(passedOn)?.memberId).toBe('ann');
    expect(seesRoom(passedOn, reader('bob', 'ann'))).toBe(false);
    expect(seesRoom(passedOn, reader('bob', 'tom'))).toBe(false);
    expect(seesRoom({ ...passedOn, openedBy: null }, reader('bob', 'tom'))).toBe(true);
  });

  it('someone in it stays in it whoever they block, and neither sees the other', () => {
    const seen = seenOf(waiting(), reader('ann', 'tom'), OPENED);
    expect(isOpenTo(waiting(), reader('ann', 'tom'), OPENED)).toBe(true);
    expect(seen.by).toBeNull();
    expect(seen.people.map((one) => [one.member.memberId, one.member.you])).toEqual([['ann', true]]);
    expect(seenOf(waiting(), reader('tom', 'ann'), OPENED).people.map((one) => one.member.memberId)).toEqual(['tom']);
  });

  it('a change by someone the reader does not see leaves what they see the same', () => {
    const at = after(STARTS, MINUTE);
    const before = going([person('tom', { state: 'going', step: 1 }), person('ann', { joinedAt: after(OPENED, SECOND) })]);
    const moved = { ...before, people: before.people.map((one) => (one.memberId === 'tom' ? { ...one, step: 2 } : one)) };
    expect(printOf(moved, reader('ann', 'tom'), at)).toBe(printOf(before, reader('ann', 'tom'), at));
    expect(printOf(moved, reader('ann'), at)).not.toBe(printOf(before, reader('ann'), at));
  });
});

describe('which room a person is given', () => {
  const NOW = after(STARTS, 30 * MINUTE);
  const justOver = going([finished('bob', after(STARTS, 20 * MINUTE))], { id: 'over' });
  const openToAll = waiting({ id: 'new', openedAt: after(NOW, -MINUTE), people: [person('tom')] });
  const newer = waiting({ id: 'newer', openedAt: after(NOW, -SECOND), people: [person('ann')], openedBy: 'ann' });
  const training = going([person('tom'), person('bob', { state: 'going' })], { id: 'mine' });
  const doneIn = going([person('tom'), finished('bob', after(STARTS, 9 * MINUTE))], { id: 'done' });

  it('the one they are busy in, then one they have finished that is still on, then the newest to join, then one just over', () => {
    const bob = reader('bob');
    const pick = (rooms: readonly Room[], busy = false) => currentOf(rooms, bob, NOW, busy)?.id ?? null;
    expect(pick([justOver, openToAll, doneIn, training], true)).toBe('mine');
    expect(pick([justOver, openToAll, doneIn])).toBe('done');
    expect(pick([justOver, openToAll, newer])).toBe('newer');
    expect(pick([justOver])).toBe('over');
    expect(pick([])).toBeNull();
    // busy in a room of another group: they could join none here
    expect(pick([justOver, openToAll], true)).toBe('over');
  });

  it('Today leaves out one they have finished, and one that is over', () => {
    const bob = reader('bob');
    expect(todayRoomOf([training, openToAll], bob, NOW, true)?.id).toBe('mine');
    expect(todayRoomOf([doneIn, openToAll], bob, NOW, false)?.id).toBe('new');
    expect(todayRoomOf([doneIn, justOver], bob, NOW, false)).toBeNull();
    expect(todayRoomOf([openToAll], reader('bob', 'tom'), NOW, false)).toBeNull();
  });

  it('shows one that is over for an hour, to those who were in it, and never one nobody started', () => {
    const ended = after(STARTS, 20 * MINUTE);
    expect(isJustOver(justOver, reader('bob'), after(ended, HOUR - 1))).toBe(true);
    expect(isJustOver(justOver, reader('bob'), after(ended, HOUR))).toBe(false);
    expect(isJustOver(justOver, reader('tom'), after(ended, MINUTE))).toBe(false);
    expect(isJustOver(waiting(), reader('tom'), after(OPENED, 16 * MINUTE))).toBe(false);
  });
});

describe('what a phone says of its person', () => {
  const tom = person('tom', { beganAt: STARTS });
  const room = going([tom]);

  it('counts for nothing before the start, and from it on', () => {
    expect(progressed(waiting(), tom, { state: 'going', step: 1 }, OPENED)).toBe(tom);
    expect(progressed(room, tom, { state: 'going', step: 1 }, after(STARTS, -1))).toBe(tom);
    expect(progressed(room, tom, { state: 'going', step: 1 }, STARTS)).toMatchObject({ state: 'going', step: 1, finishedAt: null });
  });

  it('may go back a move, and is final once done or stopped', () => {
    const at = after(STARTS, MINUTE);
    const third = progressed(room, tom, { state: 'going', step: 3 }, at);
    expect(progressed(room, third, { state: 'going', step: 2 }, at).step).toBe(2);
    for (const state of ['done', 'stopped'] as const) {
      const last = progressed(room, third, { state, step: 3 }, at);
      expect(last).toMatchObject({ state, finishedAt: at });
      expect(progressed(room, last, { state: 'going', step: 4 }, after(at, MINUTE))).toBe(last);
      expect(progressed(room, last, { state: state === 'done' ? 'stopped' : 'done', step: 4 }, after(at, MINUTE))).toBe(last);
    }
  });

  it('counts whole minutes from when they began to done, less the time paused', () => {
    const says = (from: RoomPerson, state: 'going' | 'paused' | 'done', minutes: number) => progressed(room, from, { state, step: 5 }, after(STARTS, minutes * MINUTE));
    const done = says(says(says(says(tom, 'going', 0), 'paused', 5), 'going', 8), 'done', 21.9);
    expect(done).toMatchObject({ pausedAt: null, pausedMs: 3 * MINUTE });
    expect(seenOf(going([done]), reader('ann'), after(STARTS, HOUR)).people[0]?.minutes).toBe(18);
    const straightFromPause = says(says(tom, 'paused', 5), 'done', 9);
    expect(seenOf(going([straightFromPause]), reader('ann'), after(STARTS, HOUR)).people[0]?.minutes).toBe(5);
    expect(seenOf(room, reader('ann'), STARTS).people[0]?.minutes).toBeNull();
  });

  it('says nothing new when it is the same, a second pause keeping the first one’s time', () => {
    const paused = progressed(room, tom, { state: 'paused', step: 2 }, after(STARTS, MINUTE));
    expect(progressed(room, paused, { state: 'paused', step: 2 }, after(STARTS, 2 * MINUTE))).toBe(paused);
    expect(progressed(room, paused, { state: 'paused', step: 3 }, after(STARTS, 2 * MINUTE)).pausedAt).toEqual(after(STARTS, MINUTE));
  });
});

describe('whom the line names', () => {
  it('who finished, in the order they did, less who stopped and who keeps check-ins private', () => {
    const at = (minutes: number): Date => after(STARTS, minutes * MINUTE);
    const room = going([
      finished('tom', at(25)),
      finished('ann', at(21)),
      finished('bob', at(20), 'stopped'),
      finished('sam', at(22), 'done', { sharesCheckIns: false }),
      person('cat', { state: 'going' }),
    ]);
    expect(lineNamesOf(room)).toEqual(['ann', 'tom']);
  });
});
