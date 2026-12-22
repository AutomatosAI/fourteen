// The ring's drawn part and the bars' most width (PRD-008).

import { describe, expect, it } from 'vitest';

import { BAR_MOST, GUTTER, heldBar, plotOf } from '../model';
import { arcPath } from '../rings';

describe('arcPath', () => {
  it('draws nothing for none, and nothing that is not a number', () => {
    expect(arcPath(50, 40, 0)).toBe('');
    expect(arcPath(50, 40, -1)).toBe('');
    expect(arcPath(50, 0, 0.5)).toBe('');
  });

  it('starts at the top and goes clockwise', () => {
    expect(arcPath(50, 40, 0.25)).toBe('M50 10A40 40 0 0 1 90 50');
    expect(arcPath(50, 40, 0.75)).toBe('M50 10A40 40 0 1 1 10 50');
  });

  it('draws a whole ring as two halves, and never more than one', () => {
    const whole = 'M50 10A40 40 0 0 1 50 90A40 40 0 0 1 50 10';
    expect(arcPath(50, 40, 1)).toBe(whole);
    expect(arcPath(50, 40, 3)).toBe(whole);
    expect(arcPath(50, 40, 0.99999)).toBe(whole);
  });
});

describe('bars and the plot', () => {
  it('hold a lone bar to its most, about its own middle', () => {
    const bar = { x: 100, y: 5, width: 200, height: 20 };
    const held = heldBar(bar, BAR_MOST);
    expect(held.width).toBe(BAR_MOST);
    expect(held.x + held.width / 2).toBeCloseTo(200);
    expect(heldBar({ ...bar, width: 20 }, BAR_MOST)).toEqual({ ...bar, width: 20 });
  });

  it('keep room on the right only for a chart that asks for it', () => {
    const plain = plotOf(300, 200);
    const race = plotOf(300, 200, 35);
    expect(plain.width - race.width).toBe(35 - GUTTER.right);
    expect(race.left).toBe(plain.left);
  });
});
