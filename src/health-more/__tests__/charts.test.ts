// Me's health charts in numbers and words (charts.ts), over the span the switch is on: today the
// figures alone; this week a bar a day with today marked and resting heart rate as a line; this
// month thirty days as a line and km by week. Sleep and resting heart rate against the usual range
// before the season, each point said in words and a missing day as no figure; no verdict anywhere.

import { describe, expect, it } from 'vitest';

import { addDays } from '../../lib/calendar';
import { chartOf } from '../charts';
import type { Distance, Steps } from '../read';

const series = (days: readonly string[], values: readonly (number | null)[]) => ({ days, values });
const steps = (days: Steps['days']): Steps => ({ kind: 'steps', today: null, week: 6240, days });

const MONTH = Array.from({ length: 30 }, (_, index) => addDays('2027-01-20', index - 29));

const DISTANCE: Distance = {
  kind: 'distance',
  type: 'run',
  day: '2027-01-19',
  metres: 5000,
  recent: true,
  weeks: [
    { startsOn: '2027-01-11', metres: 0 },
    { startsOn: '2027-01-18', metres: 12_440 },
  ],
  days: series(['2027-01-19', '2027-01-20'], [5230, null]),
};

describe('this week', () => {
  it('steps: a bar a day, today marked, each day in words', () => {
    const chart = chartOf(steps(series(['2027-01-19', '2027-01-20'], [6240, null])), 'week');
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
      'Steps a day, the last 2 days: Tuesday 19 January, 6,240 steps; Wednesday 20 January, no figure.',
    );
  });

  it('draws the last seven of the days read, and says seven', () => {
    const values = MONTH.map((_, index) => index);
    const chart = chartOf(steps(series(MONTH, values)), 'week');
    expect(chart?.values).toEqual([23, 24, 25, 26, 27, 28, 29]);
    expect(chart?.summary).toMatch(/^Steps a day, the last 7 days: Thursday 14 January/);
  });

  it('distance: km in sessions a day, nothing on a day with none', () => {
    const chart = chartOf(DISTANCE, 'week');
    expect(chart).toMatchObject({ shape: 'bars', values: [5.2, null], weekly: false });
    expect(chart?.points[0]).toBe('Tuesday 19 January, 5.2 km');
  });

  it('sleep and resting heart rate: against the usual range before the season, said plainly', () => {
    const nights = series(['2027-01-20'], [7.25]);
    const band = { low: 6.1, high: 7 };
    const sleep = chartOf({ kind: 'sleep', lastNight: 7.25, since: null, nights, band }, 'week');
    expect(sleep).toMatchObject({ shape: 'bars', band });
    expect(sleep?.bandWords).toBe(
      'The shaded band is your usual range in the 2 weeks before the season: 6.1 hours to 7.0 hours.',
    );
    const heart = chartOf(
      { kind: 'restingHeart', latest: 61, since: null, days: nights, band: null },
      'week',
    );
    expect(heart).toMatchObject({ shape: 'line', band: null, bandWords: null });
    expect(heart?.summary).toBe(
      'Resting heart rate, the last 1 days: Wednesday 20 January, 7 beats a minute.',
    );
  });

  it('draws no chart, never an empty axis, when the last seven days have no figure', () => {
    const old = MONTH.map((_, index) => (index < 10 ? 5000 : null));
    expect(chartOf(steps(series(MONTH, old)), 'week')).toBeNull();
    expect(chartOf(steps(series(MONTH, old)), 'month')).not.toBeNull();
  });
});

describe('this month and today', () => {
  it('steps and sleep: thirty days as a line, every seventh day named, today last', () => {
    const chart = chartOf(
      steps(
        series(
          MONTH,
          MONTH.map(() => 5000),
        ),
      ),
      'month',
    );
    expect(chart?.shape).toBe('line');
    expect(chart?.values).toHaveLength(30);
    expect(chart?.labels.filter((label) => label !== '')).toEqual([
      '23 Dec',
      '30 Dec',
      '6 Jan',
      '13 Jan',
      '20 Jan',
    ]);
    expect(chart?.labels.at(-1)).toBe('20 Jan');
    expect(chart?.points[0]).toBe('Tuesday 22 December, 5,000 steps');
  });

  it('distance: km a week, this week marked', () => {
    const chart = chartOf(DISTANCE, 'month');
    expect(chart).toMatchObject({
      values: [0, 12.4],
      labels: ['11 Jan', '18 Jan'],
      marked: 1,
      weekly: true,
    });
    expect(chart?.points).toEqual(['week of 11 Jan, 0.0 km', 'week of 18 Jan, 12.4 km']);
  });

  it('today has the figures alone, no chart', () => {
    expect(chartOf(DISTANCE, 'today')).toBeNull();
    expect(chartOf(steps(series(['2027-01-20'], [4000])), 'today')).toBeNull();
  });
});
