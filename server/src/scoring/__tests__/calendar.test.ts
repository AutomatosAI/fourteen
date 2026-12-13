// The calendar: a day in the group's zone, noon the next day in that zone (east and west of UTC,
// and on a day the clocks change), Mondays, and January 2027's weeks.

import { describe, expect, it } from 'vitest';

import { addDays, datesFrom, dayOf, dayStateOf, localNowOf, mondayOf } from '../calendar.js';
import { currentWeekOf, isFinal, seasonStateOf, weekOfDate, weeksOf, weeksSoFar } from '../weeks.js';
import { JANUARY } from './support/records.js';

const stateAt = (iso: string, zone: string, date: string) => dayStateOf(date, localNowOf(new Date(iso), zone));

describe("a day in the group's zone", () => {
  it("reads the date and the time on the group's clocks, east and west of UTC", () => {
    expect(localNowOf(new Date('2027-01-16T23:30:00Z'), 'Pacific/Auckland')).toEqual({ date: '2027-01-17', minutes: 12 * 60 + 30 });
    expect(localNowOf(new Date('2027-01-17T07:59:00Z'), 'America/Los_Angeles')).toEqual({ date: '2027-01-16', minutes: 23 * 60 + 59 });
    expect(localNowOf(new Date('2027-01-17T00:00:00Z'), 'Europe/Lisbon')).toEqual({ date: '2027-01-17', minutes: 0 });
  });

  it('keeps yesterday open until noon in a zone east of UTC (Auckland, UTC+13)', () => {
    expect(stateAt('2027-01-16T22:59:00Z', 'Pacific/Auckland', '2027-01-16')).toBe('open');
    expect(stateAt('2027-01-16T23:00:00Z', 'Pacific/Auckland', '2027-01-16')).toBe('closed');
  });

  it('keeps yesterday open until noon in a zone west of UTC (Los Angeles, UTC-8)', () => {
    expect(stateAt('2027-01-17T19:59:00Z', 'America/Los_Angeles', '2027-01-16')).toBe('open');
    expect(stateAt('2027-01-17T20:00:00Z', 'America/Los_Angeles', '2027-01-16')).toBe('closed');
  });

  it('takes noon from the clocks on a day they change (New York, 14 March 2027; Lisbon, 28 March 2027)', () => {
    expect(stateAt('2027-03-14T15:59:00Z', 'America/New_York', '2027-03-13')).toBe('open');
    expect(stateAt('2027-03-14T16:00:00Z', 'America/New_York', '2027-03-13')).toBe('closed');
    expect(stateAt('2027-03-28T10:59:00Z', 'Europe/Lisbon', '2027-03-27')).toBe('open');
    expect(stateAt('2027-03-28T11:00:00Z', 'Europe/Lisbon', '2027-03-27')).toBe('closed');
  });

  it('has today open all day, a day to come not open, and the day before yesterday closed', () => {
    const local = { date: '2027-01-17', minutes: 23 * 60 };
    expect(dayStateOf('2027-01-17', local)).toBe('open');
    expect(dayStateOf('2027-01-18', local)).toBe('to_come');
    expect(dayStateOf('2027-01-15', { date: '2027-01-17', minutes: 0 })).toBe('closed');
  });

  it('counts days and finds Mondays', () => {
    expect(mondayOf('2027-01-01')).toBe('2026-12-28');
    expect(mondayOf('2027-01-04')).toBe('2027-01-04');
    expect(mondayOf('2027-01-10')).toBe('2027-01-04');
    expect(addDays('2027-01-31', 1)).toBe('2027-02-01');
    expect(datesFrom('2027-01-30', '2027-02-01')).toEqual(['2027-01-30', '2027-01-31', '2027-02-01']);
    expect(datesFrom('2027-01-02', '2027-01-01')).toEqual([]);
    expect(() => dayOf('2027-02-30')).toThrow(RangeError);
  });
});

describe("the season's weeks", () => {
  it('cuts January 2027 into five weeks, the first Friday 1 to Sunday 3', () => {
    expect(weeksOf(JANUARY).map((week) => [week.number, week.startsOn, week.endsOn])).toEqual([
      [1, '2027-01-01', '2027-01-03'],
      [2, '2027-01-04', '2027-01-10'],
      [3, '2027-01-11', '2027-01-17'],
      [4, '2027-01-18', '2027-01-24'],
      [5, '2027-01-25', '2027-01-31'],
    ]);
    expect(weekOfDate(JANUARY, '2027-01-17')?.number).toBe(3);
    expect(weekOfDate(JANUARY, '2027-02-01')).toBeNull();
  });

  it('makes a week final at noon on the Monday after it', () => {
    const [first] = weeksOf(JANUARY);
    expect(isFinal(first!, { date: '2027-01-04', minutes: 11 * 60 + 59 })).toBe(false);
    expect(isFinal(first!, { date: '2027-01-04', minutes: 12 * 60 })).toBe(true);
  });

  it("has no week before the season, today's while it runs, and the last once it has ended", () => {
    expect(seasonStateOf(JANUARY, '2026-12-31')).toBe('before');
    expect(currentWeekOf(JANUARY, { date: '2026-12-31', minutes: 0 })).toBeNull();
    expect(weeksSoFar(JANUARY, { date: '2026-12-31', minutes: 0 })).toEqual([]);
    expect(currentWeekOf(JANUARY, { date: '2027-01-12', minutes: 0 })?.number).toBe(3);
    expect(seasonStateOf(JANUARY, '2027-02-01')).toBe('ended');
    expect(currentWeekOf(JANUARY, { date: '2027-02-09', minutes: 0 })?.number).toBe(5);
    expect(weeksSoFar(JANUARY, { date: '2027-02-09', minutes: 0 })).toHaveLength(5);
  });
});
