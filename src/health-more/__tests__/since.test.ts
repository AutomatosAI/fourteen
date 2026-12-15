// "Since you stopped" (US-210): the last seven days beside the two weeks before the season, shown
// only when each side has enough days (NOW_FLOOR of the last week, BEFORE_FLOOR of the two weeks
// before), never before the season begins, and never reaching back before the season's first day.

import { describe, expect, it } from 'vitest';

import { addDays } from '../../lib/calendar';
import type { DayFigure } from '../../health/types';
import { BEFORE_FLOOR, NOW_FLOOR, sinceYouStopped, windowsOf } from '../since';

const STARTS = '2027-01-01';

/** `count` days from `first` on, each with `value`. */
const days = (first: string, count: number, value: number): DayFigure[] =>
  Array.from({ length: count }, (_, index) => ({ day: addDays(first, index), value }));

describe('the floor on each side', () => {
  it('is four days of the last week and seven of the two weeks before', () => {
    expect(NOW_FLOOR).toBe(4);
    expect(BEFORE_FLOOR).toBe(7);
  });

  it('shows with exactly enough days on each side, as two averages', () => {
    const figures = [...days('2026-12-18', 7, 64), ...days('2027-01-07', 4, 61)];
    expect(sinceYouStopped(figures, STARTS, '2027-01-10')).toEqual({ now: 61, was: 64 });
  });

  it('shows nothing with one day too few in the last week', () => {
    const figures = [...days('2026-12-18', 14, 64), ...days('2027-01-08', 3, 61)];
    expect(sinceYouStopped(figures, STARTS, '2027-01-10')).toBeNull();
  });

  it('shows nothing with one day too few before the season', () => {
    const figures = [...days('2026-12-18', 6, 64), ...days('2027-01-04', 7, 61)];
    expect(sinceYouStopped(figures, STARTS, '2027-01-10')).toBeNull();
  });

  it('counts a day once however many figures it has', () => {
    const doubled = days('2027-01-07', 3, 61).flatMap((figure) => [figure, figure]);
    const figures = [...days('2026-12-18', 14, 64), ...doubled];
    expect(sinceYouStopped(figures, STARTS, '2027-01-10')).toBeNull();
  });
});

describe('the two windows', () => {
  it('is the seven days to today, and the fourteen before the first day', () => {
    expect(windowsOf(STARTS, '2027-01-20')).toEqual({
      now: ['2027-01-14', '2027-01-20'],
      before: ['2026-12-18', '2026-12-31'],
    });
  });

  it('never reaches back before the first day, so the season’s fourth day can show', () => {
    expect(windowsOf(STARTS, '2027-01-04').now).toEqual([STARTS, '2027-01-04']);
    // the last days before the season would sit in "the last seven days" without the first day
    const figures = [...days('2026-12-18', 10, 64), ...days('2026-12-28', 4, 99)];
    const withSeason = [...figures, ...days(STARTS, 4, 61)];
    expect(sinceYouStopped(withSeason, STARTS, '2027-01-04')?.now).toBe(61);
  });

  it('is nothing before the season begins', () => {
    const figures = days('2026-12-01', 40, 60);
    expect(sinceYouStopped(figures, STARTS, '2026-12-31')).toBeNull();
  });
});
