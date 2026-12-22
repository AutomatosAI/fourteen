// A chart's whole drawing for a box of a given size (geometry.ts): the plot inside its gutters, the
// y ticks, each line's path and points, or each bar's box. Pure: the components in this folder
// measure their width, ask for the model and draw it. A chart with nothing to draw has no lines and
// no bars, and the screen says so in words (never a broken axis).

import {
  areaPath,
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
export const GUTTER = Object.freeze({ left: 28, right: 10, top: 18, bottom: 28 });

/** The plot inside a chart of `width` by `height`. */
export function plotOf(width: number, height: number, right: number = GUTTER.right): Plot {
  return {
    left: GUTTER.left,
    top: GUTTER.top,
    width: Math.max(width - GUTTER.left - right, 1),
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
export type DrawnLine = Readonly<{
  key: string;
  d: string;
  /** The area under the line down to the axis, for its soft fill; empty with no two points together. */
  area: string;
  points: readonly (Point | null)[];
}>;

export type LineModel = Readonly<{
  plot: Plot;
  top: number;
  xs: readonly number[];
  ticks: readonly Tick[];
  lines: readonly DrawnLine[];
}>;

/** A line of more points than this draws its last only (a month of days), or the dots would touch. */
export const DOTS_MOST = 14;

/**
 * Which of a line's points are drawn as dots: all of a short line's; of a long one, the last known,
 * and any with no neighbour on either side, which no line would show.
 */
export function dotsOn(points: readonly (Point | null)[]): readonly number[] {
  const known = points.flatMap((point, index) => (point === null ? [] : [index]));
  if (points.length <= DOTS_MOST) return known;
  const alone = (index: number) =>
    (points[index - 1] ?? null) === null && (points[index + 1] ?? null) === null;
  return known.filter((index) => index === known.at(-1) || alone(index));
}

/** The highest value of any series; 0 with none. */
export function highest(series: readonly LineSeries[]): number {
  return Math.max(0, ...series.flatMap((one) => one.values.filter((value) => value !== null)));
}

/** Lines over `count` points; the axis tops at `fixedTop` (14 for a week score) unless passed. */
export function lineModel(
  series: readonly LineSeries[],
  count: number,
  size: Readonly<{ width: number; height: number; right?: number }>,
  fixedTop?: number,
): LineModel {
  const plot = plotOf(size.width, size.height, size.right);
  const top = axisTop(highest(series), fixedTop);
  const xs = xPositions(count, plot);
  const lines = series.map((one) => {
    const points = xs.map((x, index) => {
      const value = one.values[index] ?? null;
      return value === null ? null : { x, y: yOf(value, top, plot) };
    });
    const area = areaPath(points, plot.top + plot.height);
    return { key: one.key, d: linePath(points), area, points };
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

/** From this wide a bar has a trough of its own to fill, and is held to a most. */
export const WIDE_BAR = 16;
export const BAR_MOST = 47;
export const MARKED_MOST = 59;

/** A bar held to its most, about its own middle: a first week alone is a bar, not a wall. */
export function heldBar(bar: BarBox, most: number): BarBox {
  const width = Math.min(bar.width, most);
  return { ...bar, x: round1(bar.x + (bar.width - width) / 2), width };
}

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
