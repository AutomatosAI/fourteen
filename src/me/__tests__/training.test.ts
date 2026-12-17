// Your training (training.ts): sessions by kind as rings over today, the week and the month: each
// out of the target or the month's own sessions and said in words, the week's ring of all the
// server's own figure, calm words with none, and which days are asked for.

import { describe, expect, it } from 'vitest';

import { today } from '../../today/__tests__/fixtures';
import type { CheckInType } from '../../today/schemas';
import type { MyDay } from '../api';
import { rangeFor, trainingDays, trainingOf } from '../training';

const day = (date: string, type: CheckInType | null, minutes = 45): MyDay => ({
  date,
  dry: 'open',
  session: type === null ? null : { type, minutes, source: 'manual' },
});

const DAYS = [
  day('2027-01-05', 'run'),
  day('2027-01-11', 'strength'),
  day('2027-01-13', 'run'),
  day('2027-01-16', 'strength'),
  day('2027-01-17', null),
];

describe('this week', () => {
  it('is a ring for all, the server’s done and target, then one a kind out of the same target', () => {
    const training = trainingOf('week', today(), DAYS);
    expect(training.rings.map((ring) => [ring.label, ring.figure, ring.words])).toEqual([
      ['All', '3', '3 of 3'],
      ['Gym', '2', '2 of 3'],
      ['Run', '1', '1 of 3'],
    ]);
    expect(training.rings[0]?.share).toBe(1);
    expect(training.rings[2]?.share).toBeCloseTo(1 / 3);
    expect(training.rings[1]?.says).toBe('Gym: 2 of 3 sessions');
    expect(training.note).toBe('Each ring is out of your target this week: 3 sessions.');
  });

  it('keeps the ring for all at the server’s figure, whatever the days say', () => {
    const none = trainingOf('week', today(), []);
    expect(none.rings.map((ring) => ring.figure)).toEqual(['3']);
  });

  it('says so with no week in the season', () => {
    const training = trainingOf('week', today({ week: null }), DAYS);
    expect(training).toMatchObject({ rings: [], note: null });
    expect(training.empty).not.toBeNull();
  });

  it('marks the days trained on the strip, and a day not the person’s as off', () => {
    const base = today();
    if (base.week === null) throw new Error('no week');
    const week = { ...base.week, days: base.week.days.slice(2) };
    expect(trainingDays(week, base.date).map((each) => each.state)).toEqual([
      'off',
      'off',
      'done',
      'none',
      'none',
      'done',
      'none',
    ]);
    expect(trainingDays(week, base.date)[6]?.says).toBe('Sunday 17, today');
  });

  it('never says a day was dry: only sessions are on the strip', () => {
    const base = today();
    if (base.week === null) throw new Error('no week');
    expect(JSON.stringify(trainingDays(base.week, base.date))).not.toMatch(/dry|drink/);
  });
});

describe('this month and today', () => {
  it('this month: each kind out of the month’s sessions', () => {
    const training = trainingOf('month', today(), DAYS);
    expect(training.rings.map((ring) => ring.says)).toEqual([
      'Gym: 2 of 4 sessions',
      'Run: 2 of 4 sessions',
    ]);
    expect(training.note).toBe('Each ring is out of your 4 sessions this month.');
  });

  it('today: the one session with its minutes, or a calm line', () => {
    const trained = today({ date: '2027-01-16' });
    expect(trainingOf('today', trained, DAYS).rings).toEqual([
      {
        key: 'strength',
        figure: '45',
        share: 1,
        label: 'Gym',
        words: '45 min',
        says: 'Gym: 45 min',
      },
    ]);
    expect(trainingOf('today', today(), DAYS)).toMatchObject({
      rings: [],
      empty: 'No session today yet.',
    });
    expect(trainingOf('month', today(), []).empty).toBe('No sessions this month yet.');
  });
});

describe('the days asked for', () => {
  it('are the month Me already reads, unless the week runs over its edge', () => {
    expect(rangeFor('week', today())).toEqual({ from: '2027-01-01', to: '2027-01-31' });
    const base = today({ date: '2027-02-02' });
    if (base.week === null) throw new Error('no week');
    const over = { ...base, week: { ...base.week, startsOn: '2027-02-01', endsOn: '2027-02-07' } };
    expect(rangeFor('week', over).from).toBe('2027-02-01');
    const edge = { ...base, week: { ...base.week, startsOn: '2027-01-29', endsOn: '2027-02-04' } };
    expect(rangeFor('week', edge)).toEqual({ from: '2027-01-29', to: '2027-02-04' });
    expect(rangeFor('month', edge)).toEqual({ from: '2027-02-01', to: '2027-02-28' });
  });
});
