// The week's pick and the swap: deterministic (two servers pick the same), never last week's, a short
// week gets one there is time for, and weekend_double only when the week has a Saturday and a Sunday
// in the season.

import { describe, expect, it } from 'vitest';

import { CHALLENGE_KINDS } from '../kinds.js';
import { eligibleKinds, pickKind, swapKind } from '../pick.js';
import type { Span } from '../score.js';

const FULL: Span = { startsOn: '2027-01-11', endsOn: '2027-01-17' };
const NO_WEEKEND: Span = { startsOn: '2027-01-11', endsOn: '2027-01-15' };
const GROUP = '7a1f6c0e-5b0e-4d2c-9d7e-0c1b2a3d4e5f';

describe('the kinds a week can have', () => {
  it('are all of them from five days, and fewer in a shorter week, never none', () => {
    const from = (startsOn: string) => eligibleKinds({ startsOn, endsOn: '2027-01-17' });
    expect(from('2027-01-13')).toEqual([...CHALLENGE_KINDS]);
    expect(from('2027-01-14')).toEqual(CHALLENGE_KINDS.filter((kind) => kind !== 'four_days'));
    expect(from('2027-01-15')).toEqual(CHALLENGE_KINDS.filter((kind) => kind !== 'four_days' && kind !== 'mix_it_up'));
    expect(from('2027-01-16')).toEqual(['weekend_double', 'long_one', 'everyone_trains']);
    expect(from('2027-01-17')).toEqual(['long_one', 'everyone_trains']);
    expect(pickKind(GROUP, '2027-01-17', { startsOn: '2027-01-17', endsOn: '2027-01-17' }, 'long_one')).toBe('everyone_trains');
  });

  it('gets weekend_double only with a Saturday and a Sunday', () => {
    expect(eligibleKinds(FULL)).toEqual([...CHALLENGE_KINDS]);
    expect(eligibleKinds(NO_WEEKEND)).not.toContain('weekend_double');
    expect(eligibleKinds({ startsOn: '2027-01-11', endsOn: '2027-01-16' })).not.toContain('weekend_double');
  });
});

describe('the pick', () => {
  it('is the same for the same group and week, whoever works it out', () => {
    expect(pickKind(GROUP, '2027-01-11', FULL, null)).toBe(pickKind(GROUP, '2027-01-11', FULL, null));
  });

  it('is never last week’s', () => {
    const mondays = Array.from({ length: 40 }, (_, index) => new Date(Date.UTC(2027, 0, 4 + index * 7)).toISOString().slice(0, 10));
    for (const monday of mondays) {
      for (const previous of CHALLENGE_KINDS) expect(pickKind(GROUP, monday, FULL, previous)).not.toBe(previous);
    }
  });

  it('spreads across the list and never picks weekend_double without a weekend', () => {
    const mondays = Array.from({ length: 60 }, (_, index) => new Date(Date.UTC(2027, 0, 4 + index * 7)).toISOString().slice(0, 10));
    expect(new Set(mondays.map((monday) => pickKind(GROUP, monday, FULL, null))).size).toBeGreaterThan(4);
    for (const monday of mondays) expect(pickKind(GROUP, monday, NO_WEEKEND, null)).not.toBe('weekend_double');
  });
});

describe('the swap', () => {
  it('gives the next on the list', () => {
    expect(swapKind('early_bird', FULL, null)).toBe('lunch_break');
    expect(swapKind('everyone_trains', FULL, null)).toBe('early_bird');
  });

  it('skips last week’s and one the week cannot have', () => {
    expect(swapKind('early_bird', FULL, 'lunch_break')).toBe('weekend_double');
    expect(swapKind('lunch_break', NO_WEEKEND, null)).toBe('mix_it_up');
    expect(swapKind('lunch_break', NO_WEEKEND, 'mix_it_up')).toBe('long_one');
  });
});
