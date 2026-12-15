import { describe, expect, it } from 'vitest';

import { MORE_FIRST, MoreMemorySchema, begunStartOf, withAsked, withBegun } from '../memory';

describe('the season "Since you stopped" counts from', () => {
  it('is the current season once it is running or has ended', () => {
    expect(begunStartOf({ state: 'running', startsOn: '2027-01-01' }, MORE_FIRST)).toBe(
      '2027-01-01',
    );
    expect(begunStartOf({ state: 'ended', startsOn: '2027-01-01' }, MORE_FIRST)).toBe('2027-01-01');
  });

  it('is the latest season seen begun while the next one is still to come', () => {
    const seen = withBegun(MORE_FIRST, { state: 'ended', startsOn: '2026-12-01' });
    expect(begunStartOf({ state: 'before', startsOn: '2027-01-01' }, seen)).toBe('2026-12-01');
  });

  it('is none before any season has begun, or with nothing from Today', () => {
    expect(begunStartOf({ state: 'before', startsOn: '2027-01-01' }, MORE_FIRST)).toBeNull();
    expect(begunStartOf(null, MORE_FIRST)).toBeNull();
  });

  it('remembers only a begun season, keeps the asks, and keeps the same memory when nothing moved', () => {
    const asked = withAsked(MORE_FIRST, 'sleep');
    expect(withBegun(asked, { state: 'before', startsOn: '2027-01-01' })).toBe(asked);
    const seen = withBegun(asked, { state: 'running', startsOn: '2027-01-01' });
    expect(seen).toEqual({ asked: ['sleep'], begun: '2027-01-01' });
    expect(withBegun(seen, { state: 'running', startsOn: '2027-01-01' })).toBe(seen);
    expect(withAsked(seen, 'steps')).toEqual({ asked: ['sleep', 'steps'], begun: '2027-01-01' });
  });

  it('reads an entry written before it knew seasons as none seen', () => {
    const older = MoreMemorySchema.parse({ asked: ['steps'] });
    expect(begunStartOf({ state: 'before', startsOn: '2027-01-01' }, older)).toBeNull();
    expect(withBegun(older, { state: 'running', startsOn: '2027-01-01' })).toEqual({
      asked: ['steps'],
      begun: '2027-01-01',
    });
  });
});
