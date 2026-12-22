// Which workouts become check-ins (C-13, US-107): finished, 20 minutes or more, on a date Today's
// checkInDays names,
// never sent before, on a day with no session yet; the longest one a day; capped at the most a
// check-in takes. On the phone's own clock, whatever its zone.

import { describe, expect, it } from 'vitest';

import { MINUTES_MOST } from '../../today/check-in';
import {
  daysWithSessionOf,
  localDateOf,
  minutesOf,
  sessionsToSend,
  type QualifyInput,
} from '../qualify';
import { workout } from './fake-port';

const NOW = new Date(2027, 0, 17, 20, 0).getTime();

function input(overrides: Partial<QualifyInput>): QualifyInput {
  return {
    workouts: [],
    nowMs: NOW,
    checkInDays: ['2027-01-17'],
    sent: new Set(),
    daysWithSession: new Set(),
    ...overrides,
  };
}

const ids = (each: QualifyInput) => sessionsToSend(each).map((session) => session.workoutId);

describe('which workouts count', () => {
  it('a finished workout of 20 minutes today is sent with its own start, length and type', () => {
    const gym = workout('a', { day: 17, hour: 18, minute: 10 }, 52);
    expect(sessionsToSend(input({ workouts: [gym] }))).toEqual([
      { workoutId: 'a', startedAt: gym.startedAt.toISOString(), minutes: 52, type: 'strength' },
    ]);
  });

  it('19 minutes is too short; 20 is enough', () => {
    expect(ids(input({ workouts: [workout('a', { day: 17, hour: 9 }, 19)] }))).toEqual([]);
    expect(ids(input({ workouts: [workout('a', { day: 17, hour: 9 }, 20)] }))).toEqual(['a']);
  });

  it('a workout that has not ended is not sent', () => {
    expect(ids(input({ workouts: [workout('a', { day: 17, hour: 19, minute: 30 }, 45)] }))).toEqual(
      [],
    );
  });

  it('a workout counts only on a date checkInDays names (review: nothing else decides)', () => {
    const yesterday = workout('a', { day: 16, hour: 18 }, 45);
    const today = workout('t', { day: 17, hour: 9 }, 45);
    const both = ['2027-01-16', '2027-01-17'];
    expect(ids(input({ workouts: [yesterday] }))).toEqual([]);
    expect(ids(input({ workouts: [yesterday], checkInDays: both }))).toEqual(['a']);
    expect(
      ids(input({ workouts: [workout('b', { day: 15, hour: 18 }, 45)], checkInDays: both })),
    ).toEqual([]);
    // yesterday open while today is not one of the person's days: only yesterday's goes
    expect(ids(input({ workouts: [yesterday, today], checkInDays: ['2027-01-16'] }))).toEqual([
      'a',
    ]);
    // nothing open at all (before the season, after noon on the day after it): nothing goes
    expect(ids(input({ workouts: [yesterday, today], checkInDays: [] }))).toEqual([]);
  });

  it('a workout already sent, or on a day with a session, is not sent', () => {
    const gym = workout('a', { day: 17, hour: 9 }, 45);
    expect(ids(input({ workouts: [gym], sent: new Set(['a']) }))).toEqual([]);
    expect(ids(input({ workouts: [gym], daysWithSession: new Set(['2027-01-17']) }))).toEqual([]);
  });

  it('a workout with the watch counts the minutes the watch said, pauses left out (PRD-009)', () => {
    const paused = { ...workout('w', { day: 17, hour: 9 }, 25), minutes: 17 };
    expect(minutesOf(paused)).toBe(17);
    expect(ids(input({ workouts: [paused] }))).toEqual([]);
    const enough = { ...workout('w', { day: 17, hour: 9 }, 30), minutes: 22 };
    expect(sessionsToSend(input({ workouts: [enough] }))[0]?.minutes).toBe(22);
  });

  it('one a day: the longest, oldest day first', () => {
    const workouts = [
      workout('short', { day: 17, hour: 7 }, 25),
      workout('long', { day: 17, hour: 12 }, 70, 'run'),
      workout('yesterday', { day: 16, hour: 18 }, 30),
    ];
    expect(ids(input({ workouts, checkInDays: ['2027-01-16', '2027-01-17'] }))).toEqual([
      'yesterday',
      'long',
    ]);
  });

  it('a workout longer than the most is sent as the most', () => {
    const [session] = sessionsToSend(
      input({ workouts: [workout('a', { day: 17, hour: 6 }, 700)] }),
    );
    expect(session?.minutes).toBe(MINUTES_MOST);
  });
});

describe('the helpers', () => {
  it('counts whole minutes and names the local date', () => {
    const gym = workout('a', { day: 17, hour: 23, minute: 50 }, 52);
    expect(minutesOf(gym)).toBe(52);
    expect(localDateOf(gym.startedAt)).toBe('2027-01-17');
  });

  const week = [
    { date: '2027-01-11', session: true, source: 'health' as const },
    { date: '2027-01-12', session: true, source: 'manual' as const },
    { date: '2027-01-13', session: false, source: null },
    { date: '2027-01-14', session: true, source: null },
  ];

  it('from Apple Health, only a session from Health stops the sending (PRD-009 US-908)', () => {
    expect([...daysWithSessionOf(week, 'apple')]).toEqual(['2027-01-11', '2027-01-14']);
  });

  it('an older server names no source: any session stops it, as before', () => {
    const older = week.map(({ date, session }) => ({ date, session }));
    expect([...daysWithSessionOf(older, 'apple')]).toEqual([
      '2027-01-11',
      '2027-01-12',
      '2027-01-14',
    ]);
  });

  it('Health Connect is as it was: a day typed by hand stops it too', () => {
    expect([...daysWithSessionOf(week, 'health-connect')]).toEqual([
      '2027-01-11',
      '2027-01-12',
      '2027-01-14',
    ]);
  });
});
