// The day strip's days (day-strip.ts): seven, Monday first, today named in words, each with its
// mark, and a press only where the screen gives one; and the switch over Me's charts.

import { describe, expect, it, vi } from 'vitest';

import { dayNumber, daysOfWeek, sayDay } from '../day-strip';
import { FIRST_PERIOD, PERIOD_OPTIONS } from '../periods';

describe('a week as a strip of days', () => {
  it('is Monday to Sunday of the week, with today marked once and said', () => {
    const days = daysOfWeek('2027-01-13', '2027-01-13', (day) => ({
      state: day === '2027-01-11' ? 'done' : 'none',
      words: day === '2027-01-11' ? 'session' : '',
    }));
    expect(days.map((day) => day.date)).toEqual([
      '2027-01-11',
      '2027-01-12',
      '2027-01-13',
      '2027-01-14',
      '2027-01-15',
      '2027-01-16',
      '2027-01-17',
    ]);
    expect(days.filter((day) => day.today).map((day) => day.date)).toEqual(['2027-01-13']);
    expect(days[0]).toEqual({
      date: '2027-01-11',
      label: 'M',
      state: 'done',
      today: false,
      says: 'Monday 11: session',
    });
    expect(days[2]?.says).toBe('Wednesday 13, today');
  });

  it('marks no day as today in a week to come', () => {
    const days = daysOfWeek('2027-01-18', '2027-01-13', () => ({ state: 'planned', words: 'in' }));
    expect(days.some((day) => day.today)).toBe(false);
  });

  it('is a button only where the screen gives a press', () => {
    const onPress = vi.fn();
    const days = daysOfWeek('2027-01-13', '2027-01-13', (day) =>
      day === '2027-01-14'
        ? { state: 'planned', words: 'evening', selected: true, onPress }
        : { state: 'off', words: '' },
    );
    expect(days.filter((day) => day.onPress !== undefined)).toHaveLength(1);
    expect(days[3]).toMatchObject({ selected: true, onPress });
    expect('onPress' in (days[0] ?? {})).toBe(false);
  });

  it('says a day by its name and date', () => {
    expect(sayDay('2027-01-17', false, '')).toBe('Sunday 17');
    expect(dayNumber('2027-01-03')).toBe('3');
  });
});

describe('the switch over Me’s charts', () => {
  it('is Today, This week and This month, opening on the week', () => {
    expect(PERIOD_OPTIONS.map((option) => option.label)).toEqual([
      'Today',
      'This week',
      'This month',
    ]);
    expect(FIRST_PERIOD).toBe('week');
  });
});
