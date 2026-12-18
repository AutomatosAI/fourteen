// The rings' numbers (rings.ts): how much of a progress ring is drawn, and the dot ring: one dot a
// point, the first at the top, lit in order, never touching and never past the box; a short week
// and a score past its most still draw.

import { describe, expect, it } from 'vitest';

import { DOT_PITCH_MIN } from '../../today/dot-numerals';
import { dotRingOf, insideOf, pitchInside, ringOf, shareOf } from '../rings';

describe('a progress ring', () => {
  it('draws the part done, whole at the target and past it', () => {
    expect(shareOf(1, 4)).toBe(0.25);
    expect(shareOf(4, 4)).toBe(1);
    expect(shareOf(6, 4)).toBe(1);
    expect(shareOf(0, 4)).toBe(0);
  });

  it('with no target, is whole for anything done and empty for nothing', () => {
    expect(shareOf(2, 0)).toBe(1);
    expect(shareOf(0, 0)).toBe(0);
    expect(shareOf(Number.NaN, 3)).toBe(0);
  });

  it('keeps its line inside the box', () => {
    const ring = ringOf(72, 8, 0.5);
    expect(ring).toMatchObject({ centre: 36, radius: 32 });
    expect(ring.radius + 4).toBeLessThanOrEqual(36);
    expect(ring.drawn).toBeCloseTo(ring.around / 2, 1);
    expect(ringOf(72, 8, 3).drawn).toBe(ring.around);
    expect(ringOf(72, 8, -1).drawn).toBe(0);
  });
});

describe('the dot ring', () => {
  it('has a dot a point, the first at the top, lit clockwise for the score', () => {
    const dots = dotRingOf(14, 10, 200);
    expect(dots).toHaveLength(14);
    expect(dots.filter((dot) => dot.lit)).toHaveLength(10);
    expect(dots.slice(0, 10).every((dot) => dot.lit)).toBe(true);
    expect(dots[0]?.x).toBe(100);
    expect(dots[1]?.x).toBeGreaterThan(100);
  });

  it('never lets two dots touch, or one leave the box', () => {
    for (const count of [1, 2, 4, 7, 9, 14]) {
      const dots = dotRingOf(count, count, 200);
      dots.forEach((dot, index) => {
        expect(dot.x - dot.r).toBeGreaterThanOrEqual(-0.1);
        expect(dot.y - dot.r).toBeGreaterThanOrEqual(-0.1);
        expect(dot.x + dot.r).toBeLessThanOrEqual(200.1);
        expect(dot.y + dot.r).toBeLessThanOrEqual(200.1);
        const next = dots[(index + 1) % count];
        if (next === undefined || count === 1) return;
        const apart = Math.hypot(next.x - dot.x, next.y - dot.y);
        expect(apart, `${count} dots`).toBeGreaterThan(dot.r + next.r);
      });
    }
  });

  it('draws nothing for a week with no points in it, and every dot lit past the most', () => {
    expect(dotRingOf(0, 0, 200)).toEqual([]);
    expect(dotRingOf(7, 9, 200).every((dot) => dot.lit)).toBe(true);
  });

  it('leaves room in the middle for two digits at the size it gives', () => {
    const size = 200;
    const inside = insideOf(dotRingOf(14, 0, size), size);
    expect(pitchInside(14, size) * 11).toBeLessThanOrEqual(inside);
    expect(pitchInside(14, 40)).toBe(DOT_PITCH_MIN);
    expect(insideOf([], size)).toBe(0);
  });
});
