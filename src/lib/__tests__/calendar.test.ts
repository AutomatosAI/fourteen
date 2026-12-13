// Calendar dates read as the server writes them, never through the phone's time zone.

import { describe, expect, it } from 'vitest';

import {
  addDays,
  clockTime,
  datesOfMonth,
  daysInMonth,
  isWholeMonth,
  longDate,
  mondayOf,
  monthAndYear,
  monthRange,
  shortDate,
  weekOf,
  weekdayOf,
} from '../calendar';

describe('calendar dates', () => {
  it('counts days across a month and a year', () => {
    expect(addDays('2027-01-31', 1)).toBe('2027-02-01');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  });

  it('puts Monday first and Sunday last', () => {
    expect(weekdayOf('2027-01-11')).toBe(0);
    expect(weekdayOf('2027-01-17')).toBe(6);
    expect(mondayOf('2027-01-17')).toBe('2027-01-11');
    expect(weekOf('2027-01-13')).toEqual([
      '2027-01-11',
      '2027-01-12',
      '2027-01-13',
      '2027-01-14',
      '2027-01-15',
      '2027-01-16',
      '2027-01-17',
    ]);
  });

  it('knows each month’s length, a leap February too', () => {
    expect(daysInMonth(2027, 2)).toBe(28);
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(monthRange('2027-04-09')).toEqual({ from: '2027-04-01', to: '2027-04-30' });
    expect(datesOfMonth('2027-02-10')).toHaveLength(28);
  });

  it('tells a one-month season from any other', () => {
    expect(isWholeMonth({ startsOn: '2027-01-01', endsOn: '2027-01-31' })).toBe(true);
    expect(isWholeMonth({ startsOn: '2027-01-01', endsOn: '2027-01-30' })).toBe(false);
    expect(isWholeMonth({ startsOn: '2027-01-04', endsOn: '2027-02-14' })).toBe(false);
  });

  it('says dates the way the frames do', () => {
    expect(longDate('2027-01-31')).toBe('Sunday 31 January');
    expect(shortDate('2027-01-17')).toBe('Sun 17 Jan');
    expect(monthAndYear('2027-01-17')).toBe('January 2027');
  });

  it('reads a moment on the phone’s own clock as HH:MM', () => {
    expect(clockTime(new Date(2027, 0, 17, 7, 5))).toBe('07:05');
    expect(clockTime(new Date(2027, 0, 17, 21, 34))).toBe('21:34');
  });
});
