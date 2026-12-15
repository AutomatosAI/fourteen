// Two seasons one after the other (PRD-002 US-201): which day takes an answer, what Today asks and
// which week the scoring shows, when a warm-up runs into January.

import { describe, expect, it } from 'vitest';

import { dayRefusalOf, isAskedDay, openDaysOf } from '../streak.js';
import { todayOf } from '../today.js';
import { weekTableOf } from '../week-table.js';
import { at, groupOf, JANUARY, type PersonParts } from './support/records.js';
import type { SeasonInput } from '../group.js';

const WARM_UP: SeasonInput = Object.freeze({ ...JANUARY, startsOn: '2026-12-15', endsOn: '2026-12-31', forfeit: null });
const FEBRUARY: SeasonInput = Object.freeze({ ...JANUARY, startsOn: '2027-02-08', endsOn: '2027-02-28' });
const JOINED = '2026-12-14';
const local = (date: string, hour: number) => ({ date, minutes: hour * 60 });

describe('the day rule across two seasons', () => {
  it('closes the last day of the season before once the next has begun', () => {
    const seasons = { season: JANUARY, previous: WARM_UP };
    expect(dayRefusalOf(seasons, JOINED, '2026-12-31', local('2027-01-01', 9))).toBe('day_closed');
    expect(dayRefusalOf(seasons, JOINED, '2027-01-01', local('2027-01-01', 9))).toBeNull();
    expect(openDaysOf(seasons, JOINED, local('2027-01-01', 9))).toEqual(['2027-01-01']);
    expect(isAskedDay(seasons, JOINED, '2026-12-31', local('2027-01-01', 9))).toBe(false);
  });

  it('keeps the last day open the morning after while the next season has not begun', () => {
    const seasons = { season: FEBRUARY, previous: JANUARY };
    expect(dayRefusalOf(seasons, JOINED, '2027-01-31', local('2027-02-01', 11))).toBeNull();
    expect(openDaysOf(seasons, JOINED, local('2027-02-01', 11))).toEqual(['2027-01-31']);
    expect(isAskedDay(seasons, JOINED, '2027-01-31', local('2027-02-01', 11))).toBe(true);
    expect(dayRefusalOf(seasons, JOINED, '2027-01-31', local('2027-02-01', 12))).toBe('day_closed');
    expect(dayRefusalOf(seasons, JOINED, '2027-02-01', local('2027-02-01', 11))).toBe('not_in_season');
  });

  it('takes nothing from an older season or a day of none', () => {
    const seasons = { season: FEBRUARY, previous: JANUARY };
    expect(dayRefusalOf(seasons, JOINED, '2026-12-20', local('2027-02-01', 9))).toBe('not_in_season');
    expect(dayRefusalOf(seasons, '2027-01-20', '2027-01-15', local('2027-01-15', 9))).toBe('not_in_season');
  });
});

describe('Today across two seasons', () => {
  const people: readonly PersonParts[] = [{ memberId: 'ann', joinedOn: JOINED, dry: { '2026-12-31': 'dry' }, sessions: ['2026-12-30'] }];

  it('starts January at nothing on its first day, the warm-up left behind', () => {
    const input = { ...groupOf(at('2027-01-01', '09:00'), people), previous: WARM_UP };
    const today = todayOf(input, 'ann');
    expect(today.season).toEqual({ state: 'running', startsOn: '2027-01-01', endsOn: '2027-01-31' });
    expect(today.checkInDays).toEqual(['2027-01-01']);
    expect(today.dry.yesterday).toBeNull();
    expect(today.dry.seasonDays).toBe(0);
    expect(today.week).toMatchObject({ number: 1, startsOn: '2027-01-01', endsOn: '2027-01-03', score: 0, sessions: { done: 0 } });
    expect(today.group).toMatchObject({ sessions: { done: 0 }, dryDays: { done: 0 } });
  });

  it('asks the warm-up last day the morning after while January is still to come', () => {
    const input = { ...groupOf(at('2026-12-28', '09:00'), people, { ...JANUARY, startsOn: '2027-01-04' }), previous: { ...WARM_UP, endsOn: '2026-12-27' } };
    const today = todayOf(input, 'ann');
    expect(today.season.state).toBe('before');
    expect(today.checkInDays).toEqual(['2026-12-27']);
    expect(today.dry.yesterday).toMatchObject({ date: '2026-12-27', open: true });
    expect(today.week).toBeNull();
  });

  it('keys a short first week by its first day, not the Monday the warm-up shares', () => {
    const table = weekTableOf(groupOf(at('2027-01-03', '20:00'), people), () => true, '2027-01-01');
    expect(table?.week).toEqual({ number: 1, monday: '2026-12-28', startsOn: '2027-01-01', endsOn: '2027-01-03' });
    expect(weekTableOf(groupOf(at('2026-12-31', '20:00'), people, WARM_UP), () => true, '2026-12-28')?.week.endsOn).toBe('2026-12-31');
  });
});
