// The drawn switch's shape and motion (switch-motion.ts), pure: the system switch's size class, and a
// round thumb hard at its end at rest (off at the left, on at the right), never outside the track.

import { describe, expect, it } from 'vitest';

import { NATIVE_SWITCH_SIZE } from '../switch-model';
import {
  SWITCH_SHAPE,
  THUMB_SIZE,
  THUMB_TRAVEL,
  clampProgress,
  switchTarget,
  thumbOffset,
} from '../switch-motion';

describe('the drawn switch', () => {
  it("is the system switch's size: 51 by 31, a 27 pt thumb 2 pt in from the edge", () => {
    expect([SWITCH_SHAPE.width, SWITCH_SHAPE.height]).toEqual([
      NATIVE_SWITCH_SIZE.width,
      NATIVE_SWITCH_SIZE.height,
    ]);
    expect(THUMB_SIZE).toBe(27);
    expect(THUMB_TRAVEL).toBe(20);
  });

  it('rests hard at its end: off at the left, on at the right, the same gap at each', () => {
    expect(thumbOffset(switchTarget(false))).toBe(0);
    const right = SWITCH_SHAPE.inset + thumbOffset(switchTarget(true)) + THUMB_SIZE;
    expect(SWITCH_SHAPE.width - right).toBe(SWITCH_SHAPE.inset);
  });

  it('never leaves the track, for a progress past its ends or not a number', () => {
    for (const progress of [-0.4, -0.01, 0, 0.1, 0.5, 0.9, 1, 1.08, 1.5, Number.NaN]) {
      expect(thumbOffset(progress)).toBeGreaterThanOrEqual(0);
      expect(thumbOffset(progress)).toBeLessThanOrEqual(THUMB_TRAVEL);
    }
    expect(clampProgress(1.08)).toBe(1);
    expect(clampProgress(-0.2)).toBe(0);
    expect(clampProgress(Number.NaN)).toBe(0);
  });

  it('crosses evenly, half way at half its progress', () => {
    expect(thumbOffset(0.5)).toBe(THUMB_TRAVEL / 2);
  });
});
