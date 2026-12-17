// A chart's whole drawing for a box of a given size (geometry.ts): the plot inside its gutters, the
// y ticks, each line's path and points, or each bar's box. Pure: the components in this folder
// measure their width, ask for the model and draw it. A chart with nothing to draw has no lines and
// no bars, and the screen says so in words (never a broken axis).

import {
  axisTop,
  barsOf,
  linePath,
  round1,
  ticksOf,
  xPositions,
  yOf,
  type BarBox,
  type Plot,
  type Point,
} from './geometry';

/** The room left for the y labels and the x labels, and above the top line (a crown fits there). */
export const GUTTER = Object.freeze({ left: 28, right: 10, top: 18, bottom: 22 });

/** The plot inside a chart of `width` by `height`. */
export function plotOf(width: number, height: number): Plot {
  return {
    left: GUTTER.left,
    top: GUTTER.top,
    width: Math.max(width - GUTTER.left - GUTTER.right, 1),
    height: Math.max(height - GUTTER.top - GUTTER.bottom, 1),
  };
}

export type Tick = Readonly<{ value: number; y: number }>;

function ticksFor(top: number, plot: Plot): readonly Tick[] {
  return ticksOf(top)
    .filter((value) => value <= top)
    .map((value) => ({ value, y: yOf(value, top, plot) }));
}

export type LineSeries = Readonly<{ key: string; values: readonly (number | null)[] }>;
export type DrawnLine = Readonly<{ key: string; d: string; points: readonly (Point | null)[] }>;

export type LineModel = Readonly<{
  plot: Plot;
  top: number;
  xs: readonly number[];
  ticks: readonly Tick[];
  lines: readonly DrawnLine[];
}>;

/** The highest value of any series; 0 with none. */
export function highest(series: readonly LineSeries[]): number {
  return Math.max(0, ...series.flatMap((one) => one.values.filter((value) => value !== null)));
}

/** Lines over `count` points; the axis tops at `fixedTop` (14 for a week score) unless passed. */
export function lineModel(
  series: readonly LineSeries[],
  count: number,
  size: Readonly<{ width: number; height: number }>,
  fixedTop?: number,
): LineModel {
  const plot = plotOf(size.width, size.height);
  const top = axisTop(highest(series), fixedTop);
  const xs = xPositions(count, plot);
  const lines = series.map((one) => {
    const points = xs.map((x, index) => {
      const value = one.values[index] ?? null;
      return value === null ? null : { x, y: yOf(value, top, plot) };
    });
    return { key: one.key, d: linePath(points), points };
  });
  return { plot, top, xs, ticks: ticksFor(top, plot), lines };
}

export type BarModel = Readonly<{
  plot: Plot;
  top: number;
  bars: readonly BarBox[];
  /** The middle of each bar, for its label under it. */
  xs: readonly number[];
  ticks: readonly Tick[];
}>;

/** The gap between bars, as a part of the plot's width a bar is given. */
const GAP_PART = 0.35;

export function barModel(
  values: readonly (number | null)[],
  size: Readonly<{ width: number; height: number }>,
  fixedTop?: number,
  extra: readonly number[] = [],
): BarModel {
  const plot = plotOf(size.width, size.height);
  const known = values.filter((value) => value !== null);
  const top = axisTop(Math.max(0, ...known, ...extra), fixedTop);
  const gap = values.length <= 1 ? 0 : (plot.width / values.length) * GAP_PART;
  const bars = barsOf(values, top, plot, gap);
  return {
    plot,
    top,
    bars,
    xs: bars.map((bar) => round1(bar.x + bar.width / 2)),
    ticks: ticksFor(top, plot),
  };
}
