// The charts' numbers (geometry.ts, model.ts): scales, nice ticks, x positions, paths that break
// where a week is missing, bars from the foot, stacks laid end to end, the nearest point to a touch,
// and models that never draw a broken axis for no data, one point or a value past the axis.

import { describe, expect, it } from 'vitest';

import {
  areaPath,
  axisTop,
  barsOf,
  linePath,
  nearestIndex,
  niceStep,
  runsOf,
  scaleLinear,
  stackOf,
  ticksOf,
  xPositions,
  yOf,
} from '../geometry';
import { barModel, DOTS_MOST, dotsOn, GUTTER, highest, lineModel, plotOf } from '../model';

const PLOT = { left: 0, top: 0, width: 100, height: 50 };

describe('scales and ticks', () => {
  it('maps a domain onto a range, and one value to the middle', () => {
    expect(scaleLinear([0, 10], [0, 100])(5)).toBe(50);
    expect(scaleLinear([0, 10], [100, 0])(10)).toBe(0);
    expect(scaleLinear([3, 3], [0, 100])(3)).toBe(50);
  });

  it('picks 1, 2 or 5 times a power of ten', () => {
    expect(niceStep(14, 4)).toBe(5);
    expect(niceStep(41_300, 4)).toBe(20_000);
    expect(niceStep(0.8, 4)).toBe(0.2);
    expect(niceStep(0, 4)).toBe(1);
  });

  it('runs ticks from 0 past the highest value, and tops a week score at 14', () => {
    expect(ticksOf(14)).toEqual([0, 5, 10, 15]);
    expect(ticksOf(0)).toEqual([0, 1]);
    expect(axisTop(9, 14)).toBe(14);
    expect(axisTop(31, 14)).toBe(40);
  });
});

describe('positions and paths', () => {
  it('spreads points edge to edge, one in the middle', () => {
    expect(xPositions(3, PLOT)).toEqual([0, 50, 100]);
    expect(xPositions(1, PLOT)).toEqual([50]);
    expect(xPositions(0, PLOT)).toEqual([]);
  });

  it('puts 0 at the foot and the top at the top, never past either', () => {
    expect(yOf(0, 14, PLOT)).toBe(50);
    expect(yOf(14, 14, PLOT)).toBe(0);
    expect(yOf(20, 14, PLOT)).toBe(0);
    expect(yOf(-1, 14, PLOT)).toBe(50);
  });

  it('draws a path that lifts the pen where a point is missing', () => {
    const path = linePath([{ x: 0, y: 1 }, { x: 5, y: 2 }, null, { x: 9, y: 3 }]);
    expect(path).toBe('M0 1 L5 2 M9 3');
    expect(linePath([])).toBe('');
  });

  it('finds the point nearest a touch', () => {
    expect(nearestIndex(38, [0, 50, 100])).toBe(1);
    expect(nearestIndex(-20, [0, 50, 100])).toBe(0);
    expect(nearestIndex(10, [])).toBe(-1);
  });
});

describe('bars and stacks', () => {
  it('stands each bar on the foot, a missing one flat', () => {
    const bars = barsOf([10, null, 5], 10, PLOT, 5);
    expect(bars.map((bar) => bar.height)).toEqual([50, 0, 25]);
    expect(bars.map((bar) => bar.x)).toEqual([0, 35, 70]);
    expect(bars[0]?.width).toBe(30);
  });

  it('lays parts end to end in proportion to the most', () => {
    expect(stackOf([7, 5, 2], 14, 140)).toEqual([
      { start: 0, length: 70 },
      { start: 70, length: 50 },
      { start: 120, length: 20 },
    ]);
    expect(stackOf([3], 0, 100)).toEqual([{ start: 0, length: 0 }]);
  });
});

describe('models', () => {
  const size = { width: 200, height: 120 };

  it('keeps room for the labels', () => {
    expect(plotOf(200, 120)).toEqual({
      left: GUTTER.left,
      top: GUTTER.top,
      width: 200 - GUTTER.left - GUTTER.right,
      height: 120 - GUTTER.top - GUTTER.bottom,
    });
  });

  it('draws one line a series on a 14 axis, with ticks inside it', () => {
    const model = lineModel([{ key: 'a', values: [3, 14, null] }], 3, size, 14);
    expect(model.top).toBe(14);
    expect(model.ticks.map((tick) => tick.value)).toEqual([0, 5, 10]);
    expect(model.lines[0]?.points[2]).toBeNull();
    expect(model.lines[0]?.d.startsWith('M')).toBe(true);
  });

  it('draws one point alone as a point, and nothing for no series', () => {
    const one = lineModel([{ key: 'a', values: [9] }], 1, size, 14);
    expect(one.lines[0]?.d).toBe(`M${one.xs[0]} ${one.lines[0]?.points[0]?.y}`);
    expect(lineModel([], 0, size).lines).toEqual([]);
    expect(highest([])).toBe(0);
  });

  it('raises the axis for a running total past 14', () => {
    expect(lineModel([{ key: 'a', values: [14, 31] }], 2, size, 14).top).toBe(40);
  });

  it('gives each bar a label position at its middle, and an axis for a band past the bars', () => {
    const model = barModel([4, 8], size, undefined, [10]);
    expect(model.top).toBe(10);
    expect(model.xs).toHaveLength(2);
    expect(barModel([], size).bars).toEqual([]);
  });
});

describe('the soft fill under a line', () => {
  const point = (x: number) => ({ x, y: 10 });

  it('closes each run of the line down to the axis, and breaks where a point is missing', () => {
    expect(areaPath([point(0), point(5), null, point(20), point(25)], 50)).toBe(
      'M0 50 L0 10 L5 10 L5 50 Z M20 50 L20 10 L25 10 L25 50 Z',
    );
  });

  it('is nothing for a point on its own or no points', () => {
    expect(areaPath([point(0), null, point(9)], 50)).toBe('');
    expect(areaPath([], 50)).toBe('');
    expect(runsOf([null, point(1), null])).toEqual([[point(1)]]);
  });

  it('is in each line’s drawing, down to the plot’s foot', () => {
    const model = lineModel([{ key: 'a', values: [3, 7] }], 2, { width: 200, height: 100 }, 14);
    const foot = model.plot.top + model.plot.height;
    expect(model.lines[0]?.area).toContain(` ${foot} Z`);
  });
});

describe('the dots on a line', () => {
  const at = (index: number) => ({ x: index, y: 1 });

  it('are on every known point of a short line', () => {
    expect(dotsOn([at(0), null, at(2)])).toEqual([0, 2]);
  });

  it('are on the last of a long one, and on a point no line reaches', () => {
    const days = Array.from({ length: DOTS_MOST + 6 }, (_, index) => at(index));
    expect(dotsOn(days)).toEqual([DOTS_MOST + 5]);
    const broken = days.map((each, index) => (index === 3 || index === 5 ? null : each));
    expect(dotsOn(broken)).toEqual([4, DOTS_MOST + 5]);
  });
});
