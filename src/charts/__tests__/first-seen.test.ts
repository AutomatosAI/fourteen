// A bar or a ring fills once, the first time it is seen (PRD-008).

import { describe, expect, it } from 'vitest';

import { KEY_MOTION, sinkTime } from '../../ui/key-motion';
import { filledAfter, markSeen, onScreen, wasSeen } from '../first-seen';

describe('the first time a drawing is seen', () => {
  it('is kept by name', () => {
    expect(wasSeen('today:sessions')).toBe(false);
    markSeen('today:sessions');
    expect(wasSeen('today:sessions')).toBe(true);
    expect(wasSeen('today:dry')).toBe(false);
  });

  it('is when its middle is inside the window', () => {
    expect(onScreen({ y: 700, height: 100 }, 800)).toBe(true);
    expect(onScreen({ y: 760, height: 100 }, 800)).toBe(false);
    expect(onScreen({ y: -60, height: 100 }, 800)).toBe(false);
    expect(onScreen({ y: 10, height: 0 }, 800)).toBe(false);
  });

  it('is at once where the phone gives no place, so nothing is left empty', () => {
    expect(onScreen({ y: Number.NaN, height: 10 }, 800)).toBe(true);
  });

  it('fills from empty to full in its time and stays there', () => {
    expect(filledAfter(0)).toBe(0);
    expect(filledAfter(-5)).toBe(0);
    expect(filledAfter(KEY_MOTION.firstSeen / 2)).toBeGreaterThan(0.5);
    expect(filledAfter(KEY_MOTION.firstSeen)).toBe(1);
    expect(filledAfter(9_999)).toBe(1);
  });
});

describe('a key', () => {
  it('goes down quicker than it comes up, and at once under Reduce Motion', () => {
    expect(sinkTime(true, false)).toBe(KEY_MOTION.down);
    expect(sinkTime(false, false)).toBe(KEY_MOTION.up);
    expect(sinkTime(true, true)).toBe(0);
    expect(sinkTime(false, true)).toBe(0);
  });
});
