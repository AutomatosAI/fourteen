// Me's health charts in numbers and words (charts.ts): steps a day with today marked, km a week,
// sleep and resting heart rate against the usual range before the season, each point said in words
// and a missing day as no figure; no verdict anywhere.

import { describe, expect, it } from 'vitest';

import { chartOf } from '../charts';

const series = (days: readonly string[], values: readonly (number | null)[]) => ({ days, values });

describe('each kind’s chart', () => {
  it('steps: a bar a day, today marked, each day in words', () => {
    const days = series(['2027-01-19', '2027-01-20'], [6240, null]);
    const chart = chartOf({ kind: 'steps', today: null, week: 6240, days });
    expect(chart).toMatchObject({
      shape: 'bars',
      values: [6240, null],
      labels: ['T', 'W'],
      marked: 1,
      band: null,
    });
    expect(chart?.points).toEqual([
      'Tuesday 19 January, 6,240 steps',
      'Wednesday 20 January, no figure',
    ]);
    expect(chart?.summary).toBe(
      'Steps a day, the last 7 days: Tuesday 19 January, 6,240 steps; Wednesday 20 January, no figure.',
    );
  });

  it('distance: km a week, this week marked', () => {
    const weeks = [
      { startsOn: '2027-01-11', metres: 0 },
      { startsOn: '2027-01-18', metres: 12_440 },
    ];
    const chart = chartOf({
      kind: 'distance',
      type: 'run',
      day: '2027-01-19',
      metres: 5000,
      recent: true,
      weeks,
    });
    expect(chart).toMatchObject({ values: [0, 12.4], labels: ['11 Jan', '18 Jan'], marked: 1 });
    expect(chart?.points).toEqual(['week of 11 Jan, 0.0 km', 'week of 18 Jan, 12.4 km']);
  });

  it('sleep and resting heart rate: against the usual range before the season, said plainly', () => {
    const nights = series(['2027-01-20'], [7.25]);
    const sleep = chartOf({
      kind: 'sleep',
      lastNight: 7.25,
      since: null,
      nights,
      band: { low: 6.1, high: 7 },
    });
    expect(sleep).toMatchObject({ shape: 'bars', band: { low: 6.1, high: 7 } });
    expect(sleep?.bandWords).toBe(
      'The shaded band is your usual range in the 2 weeks before the season: 6.1 hours to 7.0 hours.',
    );
    const heart = chartOf({
      kind: 'restingHeart',
      latest: 61,
      since: null,
      days: nights,
      band: null,
    });
    expect(heart).toMatchObject({ shape: 'line', band: null, bandWords: null });
    expect(heart?.summary).toBe(
      'Resting heart rate, the last 14 days: Wednesday 20 January, 7 beats a minute.',
    );
  });
});
