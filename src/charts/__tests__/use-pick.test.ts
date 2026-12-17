// Picking a point with VoiceOver's or TalkBack's swipe (use-pick.ts stepped): up moves on, down moves
// back, both stop at the ends, the first swipe starts from the newest point, nothing to pick in an
// empty chart.

import { describe, expect, it } from 'vitest';

import { stepped } from '../use-pick';

describe('stepped', () => {
  it('moves one point at a time and stops at the ends', () => {
    expect(stepped(1, 4, 'increment')).toBe(2);
    expect(stepped(3, 4, 'increment')).toBe(3);
    expect(stepped(1, 4, 'decrement')).toBe(0);
    expect(stepped(0, 4, 'decrement')).toBe(0);
  });

  it('starts from the newest point, keeps the pick on any other action, and has nothing in an empty chart', () => {
    expect(stepped(null, 4, 'decrement')).toBe(2);
    expect(stepped(null, 4, 'increment')).toBe(3);
    expect(stepped(2, 4, 'activate')).toBe(2);
    expect(stepped(null, 0, 'increment')).toBeNull();
  });
});
