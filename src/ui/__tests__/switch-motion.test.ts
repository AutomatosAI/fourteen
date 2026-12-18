// The drawn switch's shape and motion (switch-motion.ts), pure: the system switch's size class, a
// round thumb hard at its end at rest (off at the left, on at the right), wider only while it
// moves, and never outside the track, whatever the spring hands it.

import { describe, expect, it } from 'vitest';

import { NATIVE_SWITCH_SIZE } from '../switch-model';
import {
  SWITCH_SHAPE,
  SWITCH_SPRING,
  THUMB_SIZE,
  THUMB_TRAVEL,
  clampProgress,
  switchTarget,
  thumbFrame,
  thumbTransform,
} from '../switch-motion';

const right = (progress: number) => thumbFrame(progress).left + thumbFrame(progress).width;

describe('the drawn switch', () => {
  it("is the system switch's size: 51 by 31, a 27 pt thumb 2 pt in from the edge", () => {
    expect([SWITCH_SHAPE.width, SWITCH_SHAPE.height]).toEqual([
      NATIVE_SWITCH_SIZE.width,
      NATIVE_SWITCH_SIZE.height,
    ]);
    expect(THUMB_SIZE).toBe(27);
    expect(THUMB_TRAVEL).toBe(20);
  });

  it('rests round and hard at its end: off at the left, on at the right', () => {
    expect(thumbFrame(switchTarget(false))).toEqual({
      left: SWITCH_SHAPE.inset,
      width: THUMB_SIZE,
    });
    expect(thumbFrame(switchTarget(true))).toEqual({
      left: SWITCH_SHAPE.width - SWITCH_SHAPE.inset - THUMB_SIZE,
      width: THUMB_SIZE,
    });
  });

  it('stretches while it moves, widest at the middle, about its own centre', () => {
    const middle = thumbFrame(0.5);
    expect(middle.width).toBe(THUMB_SIZE + SWITCH_SHAPE.stretch);
    expect(middle.left + middle.width / 2).toBe(SWITCH_SHAPE.width / 2);
    expect(thumbFrame(0.25).width).toBeGreaterThan(THUMB_SIZE);
    expect(thumbFrame(0.25).width).toBeLessThan(middle.width);
    expect(thumbFrame(0.25).width).toBeCloseTo(thumbFrame(0.75).width);
  });

  it("never leaves the track, whatever the spring's overshoot, or a value not a number", () => {
    for (const progress of [-0.4, -0.01, 0, 0.1, 0.5, 0.9, 1, 1.08, 1.5, Number.NaN]) {
      expect(thumbFrame(progress).left).toBeGreaterThanOrEqual(SWITCH_SHAPE.inset);
      expect(right(progress)).toBeLessThanOrEqual(SWITCH_SHAPE.width - SWITCH_SHAPE.inset);
    }
    expect(clampProgress(1.08)).toBe(1);
    expect(clampProgress(-0.2)).toBe(0);
    expect(clampProgress(Number.NaN)).toBe(0);
  });

  it('draws the frame as a transform on the thumb at rest at the off end, never a layout', () => {
    for (const progress of [-0.2, 0, 0.25, 0.5, 0.75, 1, 1.08, Number.NaN]) {
      const { left, width } = thumbFrame(progress);
      const [{ translateX }, { scaleX }] = thumbTransform(progress).transform;
      const drawnWidth = THUMB_SIZE * scaleX;
      const drawnCentre = SWITCH_SHAPE.inset + THUMB_SIZE / 2 + translateX;
      expect(drawnWidth).toBeCloseTo(width);
      expect(drawnCentre - drawnWidth / 2).toBeCloseTo(left);
    }
    expect(thumbTransform(0).transform).toEqual([{ translateX: 0 }, { scaleX: 1 }]);
    expect(thumbTransform(1).transform).toEqual([{ translateX: THUMB_TRAVEL }, { scaleX: 1 }]);
  });

  it('moves on a spring that settles: damped, stiff, and light', () => {
    expect(SWITCH_SPRING.damping).toBeGreaterThan(0);
    expect(SWITCH_SPRING.stiffness).toBeGreaterThan(0);
    expect(SWITCH_SPRING.mass).toBeGreaterThan(0);
  });
});
