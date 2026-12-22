// The lit drawings' numbers (PRD-008): the parts of a stacked bar inside their trough, a race's end
// circles kept off each other, a lamp's glow and lip, and which colours a look lights.

import { describe, expect, it } from 'vitest';

import { LOOK_ROLES, tokensFor } from '../../styles/tokens';
import {
  END_SIZE,
  PART_GAP,
  glowRoom,
  lipOf,
  litPairOf,
  partsIn,
  spreadEnds,
} from '../lamps-model';
import { placeEnds } from '../race-ends-model';

const TOKENS = tokensFor('classic', 'dark');
const ROLES = LOOK_ROLES.classic.dark;

describe('a stacked bar’s parts', () => {
  it('lie in order inside the trough with a gap between two', () => {
    const [first, second] = partsIn(
      [
        { start: 0, length: 60 },
        { start: 60, length: 40 },
      ],
      100,
    );
    expect(first.x).toBeGreaterThan(0);
    expect(second.x - (first.x + first.width)).toBeCloseTo(PART_GAP);
    expect(second.x + second.width).toBeLessThan(100);
  });

  it('leave out an empty part, keep a tiny one in sight, and end the last drawn one at the trough', () => {
    const parts = partsIn(
      [
        { start: 0, length: 0.2 },
        { start: 0.2, length: 99.8 },
        { start: 100, length: 0 },
      ],
      100,
    );
    expect(parts[0].width).toBe(1);
    expect(parts[1].x + parts[1].width).toBeCloseTo(98.5);
    expect(parts[2].width).toBe(0);
    expect(partsIn([{ start: 0, length: 0 }], 0)).toEqual([{ x: 0, width: 0 }]);
  });
});

describe('a race’s end circles', () => {
  const clear = (ys: readonly number[]) => {
    const order = [...ys].sort((a, b) => a - b);
    return order.every((y, index) => index === 0 || y - order[index - 1] >= END_SIZE);
  };

  it('stay on their own line where there is room', () => {
    expect(spreadEnds([100, 30], 0, 200)).toEqual([100, 30]);
  });

  it('move apart where lines end together, in the same order and inside the chart', () => {
    for (const ends of [
      [50, 50, 50],
      [0, 1, 2, 3],
      [198, 199, 200],
      [10, 190, 12, 188],
    ]) {
      const ys = spreadEnds(ends, 0, 200) ?? [];
      expect(ys).toHaveLength(ends.length);
      expect(clear(ys)).toBe(true);
      expect(Math.min(...ys)).toBeGreaterThanOrEqual(END_SIZE / 2);
      expect(Math.max(...ys)).toBeLessThanOrEqual(200 - END_SIZE / 2);
    }
  });

  it('are not drawn at all where they would not fit', () => {
    expect(spreadEnds([1, 2, 3], 0, END_SIZE * 2)).toBeNull();
  });

  it('go only to the lines that reach the last point', () => {
    const end = (key: string) => ({ key, initial: key, colour: 'x', strong: false });
    const last = (key: string) => (key === 'a' ? { x: 5, y: 60 } : null);
    expect(placeEnds([end('a'), end('b')], last, 200)).toEqual([
      { ...end('a'), from: { x: 5, y: 60 }, y: 60 },
    ]);
    expect(placeEnds([end('a')], last, 10)).toEqual([]);
  });
});

describe('a lamp', () => {
  it('has a lip never too thin to see and room round it for its glow', () => {
    expect(lipOf(10)).toBe(2);
    expect(lipOf(1)).toBe(0.8);
    expect(glowRoom(10)).toBe(3);
  });

  it('is lit in the look’s own pair, and any other colour is drawn as it is', () => {
    const { relief, colours } = TOKENS;
    const roles = ROLES;
    expect(litPairOf(roles.session, roles, relief)).toBe(relief.lit.session);
    expect(litPairOf(roles.dry, roles, relief)).toBe(relief.lit.dry);
    const flat = colours.mutedForeground;
    expect(litPairOf(flat, roles, relief)).toEqual({ top: flat, bottom: flat });
  });
});
