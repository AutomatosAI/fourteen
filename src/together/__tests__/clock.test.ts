// The room's clock: a phone ten minutes wrong still starts with the rest.

import { describe, expect, it } from 'vitest';

import { beginAt, CLOCK_SET_MS, nextOffset, onPhoneClock, secondsToStart } from '../clock';

const SERVER = Date.parse('2027-02-01T18:03:00.000Z');
const TEN_MINUTES = 10 * 60_000;
const STARTS = '2027-02-01T18:03:05.000Z';
const answered = (at: number) => new Date(at).toISOString();

describe('the difference between the two clocks', () => {
  it.each([TEN_MINUTES, -TEN_MINUTES])('puts the start right on a phone %i ms wrong', (wrong) => {
    const readAt = SERVER + wrong;
    const offset = nextOffset(null, answered(SERVER), readAt);
    expect(offset).toBe(-wrong);
    const startsLocal = onPhoneClock(STARTS, offset ?? 0);
    expect(startsLocal - readAt).toBe(5_000);
    expect(secondsToStart(startsLocal, readAt)).toBe(5);
  });

  it('keeps the quickest answer: a slow one never moves the start later', () => {
    const quick = nextOffset(null, answered(SERVER), SERVER + 100);
    expect(nextOffset(quick, answered(SERVER), SERVER + 2_000)).toBe(-100);
    expect(nextOffset(quick, answered(SERVER), SERVER + 20)).toBe(-20);
  });

  it('takes the newer one when the phone’s clock was set', () => {
    const before = nextOffset(null, answered(SERVER), SERVER);
    expect(nextOffset(before, answered(SERVER), SERVER + CLOCK_SET_MS + 1)).toBe(
      -(CLOCK_SET_MS + 1),
    );
  });

  it('keeps what it had when an answer says nothing', () => {
    expect(nextOffset(7, 'not a time', SERVER)).toBe(7);
    expect(nextOffset(7, answered(SERVER), 0)).toBe(7);
  });
});

describe('the count down and the beginning', () => {
  it('counts whole seconds up, and stops at none', () => {
    expect(secondsToStart(10_000, 5_001)).toBe(5);
    expect(secondsToStart(10_000, 9_999)).toBe(1);
    expect(secondsToStart(10_000, 12_000)).toBe(0);
  });

  it('begins at the start when on time, and now when it came late', () => {
    expect(beginAt(10_000, 10_100)).toBe(10_000);
    expect(beginAt(10_000, 10_000 + 5 * 60_000)).toBe(310_000);
  });
});
