// The weeks dinners can be planned for, their nights, and what a route names (week.ts, paths.ts).

import { describe, expect, it } from 'vitest';

import { dinnerPath, dinnersPath } from '../paths';
import {
  dinnersToday,
  draftParam,
  isMonday,
  nightName,
  nightParam,
  nightsLeft,
  shortNightName,
  tonightIn,
  weekParam,
  weeksFrom,
} from '../week';
import { MONDAY, NEXT_MONDAY } from './fixtures';

describe('the two weeks', () => {
  it('are this one and the next, by their Mondays, on any day', () => {
    for (const today of [MONDAY, '2027-01-20', '2027-01-24']) {
      expect(weeksFrom(today)).toEqual({ current: MONDAY, next: NEXT_MONDAY });
    }
  });

  it('are read on UTC for a person in no group, as the server does', () => {
    const late = new Date('2027-01-24T23:30:00.000Z');
    expect(dinnersToday(late, false)).toBe('2027-01-24');
  });

  it('count the nights still to come, tonight among them', () => {
    expect(nightsLeft(MONDAY, MONDAY)).toBe(7);
    expect(nightsLeft(MONDAY, '2027-01-23')).toBe(2);
    expect(nightsLeft(MONDAY, '2027-01-24')).toBe(1);
    expect(nightsLeft(NEXT_MONDAY, '2027-01-24')).toBe(7);
    expect(nightsLeft(MONDAY, NEXT_MONDAY)).toBe(0);
  });

  it('name their nights, and tonight only in its own week', () => {
    expect(nightName(MONDAY, 'tue')).toBe('Tuesday');
    expect(shortNightName(MONDAY, 'sun')).toBe('Sun');
    expect(tonightIn(MONDAY, '2027-01-20')).toBe('wed');
    expect(tonightIn(NEXT_MONDAY, '2027-01-20')).toBeNull();
  });
});

describe('what a route names', () => {
  it('reads back the paths it wrote', () => {
    expect(dinnersPath(MONDAY)).toBe('/coaches/dinners?week=2027-01-18');
    expect(dinnerPath(MONDAY, 'tue', 'draft')).toBe(
      '/coaches/dinners/tue?week=2027-01-18&of=draft',
    );
    expect(weekParam({ week: MONDAY })).toBe(MONDAY);
    expect(nightParam({ day: 'tue' })).toBe('tue');
    expect(draftParam({ of: 'draft' })).toBe(true);
    expect(draftParam({ of: 'kept' })).toBe(false);
  });

  it('takes nothing that is not a Monday or a night', () => {
    for (const week of ['2027-01-19', '2027-13-01', '2027-02-30', 'monday', '', [MONDAY]]) {
      expect(weekParam({ week })).toBeNull();
    }
    expect(isMonday(MONDAY)).toBe(true);
    expect(weekParam({})).toBeNull();
    expect(nightParam({ day: 'someday' })).toBeNull();
  });
});
