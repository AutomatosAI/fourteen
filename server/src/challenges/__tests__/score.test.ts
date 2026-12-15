// Who has done the week's challenge, from check-ins alone: each kind's rule and its edges, the
// group's clock (a session's start read in the group's zone), a short week, a check-in taken back
// or replaced by a Health one at another time, a member who stops sharing and one who joined
// midweek.

import { describe, expect, it } from 'vitest';

import type { CheckIn, CheckInType, PersonRecord } from '../../scoring/person.js';
import type { ChallengeKind } from '../kinds.js';
import {
  countedForGroup,
  groupProgressOf,
  isSettled,
  isSettledForGroup,
  personProgressOf,
  sessionsIn,
  weekDoneOf,
  weekdayOf,
  type Span,
} from '../score.js';

const LISBON = 'Europe/Lisbon';
const NEW_YORK = 'America/New_York';
/** Monday 11 to Sunday 17 January 2027. */
const WEEK: Span = { startsOn: '2027-01-11', endsOn: '2027-01-17' };

type Session = readonly [date: string, startedAt: string, minutes: number, type: CheckInType];

function personOf(memberId: string, sessions: readonly Session[], extra: Partial<PersonRecord> = {}): PersonRecord {
  const checkIns = new Map<string, CheckIn>(
    sessions.map(([date, startedAt, minutes, type]) => [date, { date, startedAt: new Date(startedAt), minutes, type, source: 'manual' }]),
  );
  return { memberId, displayName: memberId, joinedAt: new Date('2026-12-20T10:00:00Z'), targets: [], dry: new Map(), checkIns, ...extra };
}

const progress = (kind: ChallengeKind, sessions: readonly Session[], zone = LISBON, span = WEEK) =>
  personProgressOf(kind, personOf('a', sessions), zone, span);

describe('each kind', () => {
  it('early_bird: two sessions that start before 08:00 on the group clock', () => {
    expect(progress('early_bird', [['2027-01-11', '2027-01-11T07:59:00Z', 30, 'run']])).toEqual({ done: 1, target: 2, met: false });
    const two: Session[] = [
      ['2027-01-11', '2027-01-11T07:00:00Z', 30, 'run'],
      ['2027-01-12', '2027-01-12T07:59:00Z', 30, 'run'],
    ];
    expect(progress('early_bird', two)).toEqual({ done: 2, target: 2, met: true });
    expect(progress('early_bird', [['2027-01-11', '2027-01-11T08:00:00Z', 30, 'run'], two[0]!])?.done).toBe(1);
  });

  it('reads the start on the group clock, not UTC', () => {
    // 12:30 UTC is 12:30 in Lisbon (lunch) and 07:30 in New York (early).
    const sessions: Session[] = [
      ['2027-01-11', '2027-01-11T12:30:00Z', 30, 'run'],
      ['2027-01-12', '2027-01-12T12:30:00Z', 30, 'run'],
    ];
    expect(progress('lunch_break', sessions, LISBON)?.met).toBe(true);
    expect(progress('early_bird', sessions, LISBON)?.met).toBe(false);
    expect(progress('early_bird', sessions, NEW_YORK)?.met).toBe(true);
    expect(progress('lunch_break', sessions, NEW_YORK)?.met).toBe(false);
  });

  it('lunch_break: from 11:30 to 14:00, both ends in', () => {
    const at = (time: string): Session[] => [
      ['2027-01-11', `2027-01-11T${time}:00Z`, 30, 'walk'],
      ['2027-01-12', `2027-01-12T${time}:00Z`, 30, 'walk'],
    ];
    expect(progress('lunch_break', at('11:30'))?.met).toBe(true);
    expect(progress('lunch_break', at('14:00'))?.met).toBe(true);
    expect(progress('lunch_break', at('11:29'))?.done).toBe(0);
    expect(progress('lunch_break', at('14:01'))?.done).toBe(0);
  });

  it('weekend_double: a session on Saturday and one on Sunday', () => {
    expect(weekdayOf('2027-01-16')).toBe(5);
    expect(weekdayOf('2027-01-17')).toBe(6);
    expect(weekdayOf('2027-01-11')).toBe(0);
    const saturday: Session = ['2027-01-16', '2027-01-16T10:00:00Z', 30, 'run'];
    expect(progress('weekend_double', [saturday])).toEqual({ done: 1, target: 2, met: false });
    expect(progress('weekend_double', [saturday, ['2027-01-17', '2027-01-17T10:00:00Z', 30, 'run']])?.met).toBe(true);
    expect(progress('weekend_double', [saturday, ['2027-01-15', '2027-01-15T10:00:00Z', 30, 'run']])?.met).toBe(false);
  });

  it('mix_it_up: three different kinds of session', () => {
    const sessions: Session[] = [
      ['2027-01-11', '2027-01-11T10:00:00Z', 30, 'run'],
      ['2027-01-12', '2027-01-12T10:00:00Z', 30, 'run'],
      ['2027-01-13', '2027-01-13T10:00:00Z', 30, 'yoga'],
    ];
    expect(progress('mix_it_up', sessions)).toEqual({ done: 2, target: 3, met: false });
    expect(progress('mix_it_up', [...sessions, ['2027-01-14', '2027-01-14T10:00:00Z', 30, 'swim']])?.met).toBe(true);
  });

  it('long_one: one session of an hour or more', () => {
    expect(progress('long_one', [['2027-01-11', '2027-01-11T10:00:00Z', 59, 'cycle']])?.met).toBe(false);
    expect(progress('long_one', [['2027-01-11', '2027-01-11T10:00:00Z', 60, 'cycle']])).toEqual({ done: 1, target: 1, met: true });
  });

  it('four_days: sessions on four days, done counted up to the target', () => {
    const days = ['11', '12', '13', '14', '15'].map((day): Session => [`2027-01-${day}`, `2027-01-${day}T10:00:00Z`, 30, 'run']);
    expect(progress('four_days', days.slice(0, 3))).toEqual({ done: 3, target: 4, met: false });
    expect(progress('four_days', days)).toEqual({ done: 4, target: 4, met: true });
  });

  it('back_to_back: sessions two days running', () => {
    const apart: Session[] = [
      ['2027-01-11', '2027-01-11T10:00:00Z', 30, 'run'],
      ['2027-01-13', '2027-01-13T10:00:00Z', 30, 'run'],
    ];
    expect(progress('back_to_back', apart)).toEqual({ done: 1, target: 2, met: false });
    expect(progress('back_to_back', [...apart, ['2027-01-14', '2027-01-14T10:00:00Z', 30, 'run']])?.met).toBe(true);
  });

  it('out_the_door: two sessions out of a run, a walk or a cycle', () => {
    const sessions: Session[] = [
      ['2027-01-11', '2027-01-11T10:00:00Z', 30, 'walk'],
      ['2027-01-12', '2027-01-12T10:00:00Z', 30, 'strength'],
    ];
    expect(progress('out_the_door', sessions)?.done).toBe(1);
    expect(progress('out_the_door', [...sessions, ['2027-01-13', '2027-01-13T10:00:00Z', 30, 'cycle']])?.met).toBe(true);
  });

  it('everyone_trains has no progress of a person: it is the group’s', () => {
    expect(progress('everyone_trains', [['2027-01-11', '2027-01-11T10:00:00Z', 30, 'run']])).toBeNull();
  });
});

describe('the week', () => {
  it('counts only sessions in the week (a short week is cut to the season)', () => {
    const short: Span = { startsOn: '2027-01-13', endsOn: '2027-01-17' };
    const person = personOf('a', [
      ['2027-01-11', '2027-01-11T07:00:00Z', 30, 'run'],
      ['2027-01-12', '2027-01-12T07:00:00Z', 30, 'run'],
      ['2027-01-13', '2027-01-13T07:00:00Z', 30, 'run'],
      ['2027-01-18', '2027-01-18T07:00:00Z', 30, 'run'],
    ]);
    expect(sessionsIn(person, LISBON, short).map((session) => session.date)).toEqual(['2027-01-13']);
    expect(personProgressOf('early_bird', person, LISBON, short)?.done).toBe(1);
    expect(personProgressOf('early_bird', person, LISBON, WEEK)?.done).toBe(2);
  });

  it('a check-in taken back takes back the challenge it won', () => {
    const sessions: Session[] = [['2027-01-11', '2027-01-11T10:00:00Z', 75, 'run']];
    expect(weekDoneOf('long_one', [personOf('a', sessions)], LISBON, WEEK).members).toEqual(['a']);
    expect(weekDoneOf('long_one', [personOf('a', [])], LISBON, WEEK).members).toEqual([]);
  });

  it('a check-in replaced by a Health one with another time is read at the new time', () => {
    const manual: Session[] = [
      ['2027-01-11', '2027-01-11T07:00:00Z', 30, 'run'],
      ['2027-01-12', '2027-01-12T07:00:00Z', 30, 'run'],
    ];
    expect(weekDoneOf('early_bird', [personOf('a', manual)], LISBON, WEEK).members).toEqual(['a']);
    const health: Session[] = [manual[0]!, ['2027-01-12', '2027-01-12T09:15:00Z', 30, 'run']];
    expect(weekDoneOf('early_bird', [personOf('a', health)], LISBON, WEEK).members).toEqual([]);
  });

  it('lists every member who has done one of their own, sharing or not (what a reader sees is cut later)', () => {
    const long: Session[] = [['2027-01-11', '2027-01-11T10:00:00Z', 90, 'run']];
    const quiet = personOf('b', long, { shares: { checkIns: false, dryDays: true } });
    expect(weekDoneOf('long_one', [personOf('a', long), quiet, personOf('c', [])], LISBON, WEEK)).toEqual({ members: ['a', 'b'], group: null });
  });
});

describe('everyone_trains', () => {
  const trained: Session[] = [['2027-01-12', '2027-01-12T10:00:00Z', 30, 'run']];

  it('is done when every counted member has trained once', () => {
    expect(groupProgressOf([personOf('a', trained), personOf('b', [])], LISBON, WEEK)).toEqual({ done: 1, target: 2, met: false });
    expect(groupProgressOf([personOf('a', trained), personOf('b', trained)], LISBON, WEEK)).toEqual({ done: 2, target: 2, met: true });
  });

  it('leaves out a member who stops sharing check-ins: in neither its count nor its list', () => {
    const quiet = personOf('b', [], { shares: { checkIns: false, dryDays: true } });
    expect(countedForGroup([personOf('a', trained), quiet], LISBON, WEEK).map((person) => person.memberId)).toEqual(['a']);
    expect(groupProgressOf([personOf('a', trained), quiet], LISBON, WEEK)).toEqual({ done: 1, target: 1, met: true });
  });

  it('counts a member who joined midweek, and not one who joined after the week', () => {
    const midweek = personOf('b', trained, { joinedAt: new Date('2027-01-12T09:00:00Z') });
    const later = personOf('c', [], { joinedAt: new Date('2027-01-18T09:00:00Z') });
    expect(groupProgressOf([personOf('a', trained), midweek, later], LISBON, WEEK)).toEqual({ done: 2, target: 2, met: true });
  });

  it('a member joining on the week’s last day in the zone counts, though it is the next day in UTC', () => {
    // 23:30 on Sunday in New York is 04:30 on Monday UTC.
    const late = personOf('b', [], { joinedAt: new Date('2027-01-18T04:30:00Z') });
    expect(groupProgressOf([personOf('a', trained), late], NEW_YORK, WEEK).target).toBe(2);
    expect(groupProgressOf([personOf('a', trained), late], LISBON, WEEK).target).toBe(1);
  });

  it('is never done by an empty count', () => {
    expect(groupProgressOf([], LISBON, WEEK)).toEqual({ done: 0, target: 0, met: false });
  });
});

describe('settled', () => {
  it('once anyone has done it, or the group has', () => {
    expect(isSettled({ members: [], group: null })).toBe(false);
    expect(isSettled({ members: ['a'], group: null })).toBe(true);
    expect(isSettled({ members: [], group: { done: 1, target: 2, met: false } })).toBe(false);
    expect(isSettled({ members: [], group: { done: 2, target: 2, met: true } })).toBe(true);
  });

  it('as the group may know it: a member who keeps check-ins private never settles it', () => {
    const long: readonly Session[] = [['2027-01-12', '2027-01-12T18:00:00Z', 75, 'run']];
    const quiet = personOf('b', long, { shares: { checkIns: false, dryDays: true } });
    expect(isSettledForGroup('long_one', [personOf('a', []), quiet], LISBON, WEEK)).toBe(false);
    expect(isSettledForGroup('long_one', [personOf('a', long), quiet], LISBON, WEEK)).toBe(true);
    expect(weekDoneOf('long_one', [quiet], LISBON, WEEK).members).toEqual(['b']);
  });
});
