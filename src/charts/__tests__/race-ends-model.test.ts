// Where a race's end circles sit (PRD-008): kept off each other, inside the chart, on every line or
// on none.

import { describe, expect, it } from 'vitest';

import { plotOf } from '../model';
import { RACE_HEIGHT, discSize, placeEnds, raceFrame, spreadEnds } from '../race-ends-model';

const SIZE = 23;

describe('a race’s end circles', () => {
  const clear = (ys: readonly number[]) => {
    const order = [...ys].sort((a, b) => a - b);
    return order.every((y, index) => index === 0 || y - order[index - 1] >= SIZE);
  };

  it('stay on their own line where there is room', () => {
    expect(spreadEnds([100, 30], 0, 200, SIZE)).toEqual([100, 30]);
  });

  it('move apart where lines end together, in the same order and inside the chart', () => {
    for (const ends of [
      [50, 50, 50],
      [0, 1, 2, 3],
      [198, 199, 200],
      [10, 190, 12, 188],
    ]) {
      const ys = spreadEnds(ends, 0, 200, SIZE) ?? [];
      expect(ys).toHaveLength(ends.length);
      expect(clear(ys)).toBe(true);
      expect(Math.min(...ys)).toBeGreaterThanOrEqual(SIZE / 2);
      expect(Math.max(...ys)).toBeLessThanOrEqual(200 - SIZE / 2);
    }
  });

  it('are not drawn at all where they would not fit', () => {
    expect(spreadEnds([1, 2, 3], 0, SIZE * 2, SIZE)).toBeNull();
  });

  it('go only to the lines that reach the last point', () => {
    const end = (key: string) => ({ key, initial: key, colour: 'x', strong: false });
    const last = (key: string) => (key === 'a' ? { x: 5, y: 60 } : null);
    expect(placeEnds([end('a'), end('b')], last, 200, 22)).toEqual([
      { ...end('a'), from: { x: 5, y: 60 }, y: 60 },
    ]);
    expect(placeEnds([end('a')], last, 10, 22)).toEqual([]);
  });

  it('all fit: the chart grows for a big group and for large text, and past its tallest has none', () => {
    expect(raceFrame(5, 1)).toEqual({ circles: true, height: RACE_HEIGHT });
    for (const fontScale of [0.85, 1, 1.35, 2, 3.1]) {
      for (let count = 1; count <= 20; count += 1) {
        const { circles, height } = raceFrame(count, fontScale);
        const plot = plotOf(300, height);
        const ends = Array.from({ length: count }, (_, i) => ({
          key: `${i}`,
          initial: 'A',
          colour: 'x',
          strong: false,
        }));
        const at = { x: 0, y: plot.top + plot.height };
        const placed = placeEnds(ends, () => at, at.y, discSize(fontScale));
        if (circles) expect(placed, `${count} at ${fontScale}`).toHaveLength(count);
        else expect(height).toBe(RACE_HEIGHT);
      }
    }
    expect(raceFrame(10, 1).circles).toBe(true);
    expect(raceFrame(20, 1).circles).toBe(false);
  });
});
