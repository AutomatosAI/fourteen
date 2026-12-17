// What Me's health charts draw (series.ts): the last days with a missing day as no figure, the
// Mondays of the last weeks, km a week from the sessions, and the usual range before the season:
// the middle half of those days, only with enough of them.

import { describe, expect, it } from 'vitest';

import { addDays } from '../../lib/calendar';
import { lastDays, metresByWeek, seriesOn, usualBand, weekStarts } from '../series';

const days = (first: string, values: readonly number[]) =>
  values.map((value, index) => ({ day: addDays(first, index), value }));

describe('the last days', () => {
  it('runs to today, the oldest first, a day with no figure as null', () => {
    const last = lastDays('2027-01-20', 3);
    expect(last).toEqual(['2027-01-18', '2027-01-19', '2027-01-20']);
    expect(seriesOn(days('2027-01-19', [8000]), last).values).toEqual([null, 8000, null]);
  });
});

describe('km in sessions by week', () => {
  it('counts each week from its Monday, a week with no session as 0', () => {
    const starts = weekStarts('2027-01-20', 3);
    expect(starts).toEqual(['2027-01-04', '2027-01-11', '2027-01-18']);
    const sessions = [
      { day: '2027-01-03', metres: 999 },
      { day: '2027-01-04', metres: 5000 },
      { day: '2027-01-10', metres: 2500 },
      { day: '2027-01-19', metres: 3000 },
    ];
    expect(metresByWeek(sessions, starts)).toEqual([
      { startsOn: '2027-01-04', metres: 7500 },
      { startsOn: '2027-01-11', metres: 0 },
      { startsOn: '2027-01-18', metres: 3000 },
    ]);
  });
});

describe('the usual range before the season', () => {
  const before = days('2026-12-18', [60, 62, 64, 66, 61, 63, 65, 60, 62, 64, 66, 61, 63, 65]);

  it('is the middle half of the two weeks before the first day', () => {
    expect(usualBand(before, '2027-01-01', '2027-01-20')).toEqual({ low: 61.25, high: 64.75 });
  });

  it('leaves out days in the season, and needs half the days', () => {
    const inSeason = days('2027-01-01', [90, 90, 90]);
    expect(usualBand([...before, ...inSeason], '2027-01-01', '2027-01-20')).toEqual({
      low: 61.25,
      high: 64.75,
    });
    expect(usualBand(before.slice(0, 6), '2027-01-01', '2027-01-20')).toBeNull();
    expect(usualBand(before, null, '2027-01-20')).toBeNull();
  });
});
