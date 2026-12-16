// The week from the phone (docs/api.md, "A coach and your week"): its strict shape with ranges, and
// the one sentence of fixed words the server writes from it, tested whole.

import { describe, expect, it } from 'vitest';

import { durationWords, weekSchema, weekSentenceOf } from '../week.js';

const WEEK = Object.freeze({ sessions: { count: 4, minutes: 190 }, sleepMinutes: 400, restingHeartRate: 61, steps: 8200 });

describe('weekSchema', () => {
  it('takes the four, each null when the phone does not read it, at the ends of their ranges', () => {
    for (const week of [
      WEEK,
      { ...WEEK, sessions: null, sleepMinutes: null, restingHeartRate: null },
      { sessions: { count: 0, minutes: 0 }, sleepMinutes: 0, restingHeartRate: 20, steps: 0 },
      { sessions: { count: 50, minutes: 5000 }, sleepMinutes: 1000, restingHeartRate: 220, steps: 100_000 },
    ]) {
      expect(weekSchema.safeParse(week).success, JSON.stringify(week)).toBe(true);
    }
  });

  it.each([
    ['all four null', { sessions: null, sleepMinutes: null, restingHeartRate: null, steps: null }],
    ['one left out', { sessions: null, sleepMinutes: 400, restingHeartRate: 61 }],
    ['another field', { ...WEEK, weight: 80 }],
    ['a field inside sessions', { ...WEEK, sessions: { count: 4, minutes: 190, place: 'park' } }],
    ['a fraction', { ...WEEK, steps: 8200.5 }],
    ['a number as text', { ...WEEK, sleepMinutes: '400' }],
    ['too many sessions', { ...WEEK, sessions: { count: 51, minutes: 190 } }],
    ['too many minutes', { ...WEEK, sessions: { count: 4, minutes: 5001 } }],
    ['too much sleep', { ...WEEK, sleepMinutes: 1001 }],
    ['a heart rate too low', { ...WEEK, restingHeartRate: 19 }],
    ['a heart rate too high', { ...WEEK, restingHeartRate: 221 }],
    ['too many steps', { ...WEEK, steps: 100_001 }],
    ['below zero', { ...WEEK, steps: -1 }],
  ])('refuses %s', (_name, week) => {
    expect(weekSchema.safeParse(week).success).toBe(false);
  });
});

describe('weekSentenceOf', () => {
  it('writes the whole week in one sentence of fixed words', () => {
    expect(weekSentenceOf(WEEK)).toBe(
      "For this reply only, the person's phone says that over the last seven days they trained 4 times for 190 minutes in all, " +
        'they slept 6 hours and 40 minutes a night on average, their resting heart rate was 61 beats a minute on average and ' +
        'they walked 8200 steps a day on average.',
    );
  });

  it('writes only what the phone sent, and one of each in the singular', () => {
    expect(weekSentenceOf({ sessions: { count: 1, minutes: 1 }, sleepMinutes: null, restingHeartRate: null, steps: 1 })).toBe(
      "For this reply only, the person's phone says that over the last seven days they trained 1 time for 1 minute in all and " +
        'they walked 1 step a day on average.',
    );
    expect(weekSentenceOf({ sessions: null, sleepMinutes: 420, restingHeartRate: null, steps: null })).toBe(
      "For this reply only, the person's phone says that over the last seven days they slept 7 hours a night on average.",
    );
  });

  it('says a duration in hours and minutes', () => {
    expect([0, 1, 45, 60, 61, 120, 401].map(durationWords)).toEqual([
      '0 hours',
      '1 minute',
      '45 minutes',
      '1 hour',
      '1 hour and 1 minute',
      '2 hours',
      '6 hours and 41 minutes',
    ]);
  });
});
