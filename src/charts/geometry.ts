// The charts' drawing as numbers (Boards and Me): scales, tick choice, x positions, line paths, bar
// and stack geometry, and the nearest point to a touch. Pure, so every chart's shape is tested in
// node and the components only draw what these give. Nothing here counts a score: every value comes
// from the server's answer or from the phone's own health store, as the screen read it.

export type Point = Readonly<{ x: number; y: number }>;

/** Where a chart draws inside its box: the plot's edges, in points. */
export type Plot = Readonly<{ left: number; top: number; width: number; height: number }>;

/** Tenths of a point: paths stay short and the same on every phone. */
const TENTHS = 10;
export const round1 = (value: number): number => Math.round(value * TENTHS) / TENTHS;

/** Maps a value in `domain` onto `range`; a domain of one value maps to the range's middle. */
export function scaleLinear(
  domain: readonly [number, number],
  range: readonly [number, number],
): (value: number) => number {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  if (d0 === d1) return () => (r0 + r1) / 2;
  return (value) => r0 + ((value - d0) * (r1 - r0)) / (d1 - d0);
}

const NICE_STEPS = [1, 2, 5] as const;
const BASE = 10;

/** The smallest of 1, 2 or 5 times a power of ten that splits `span` into at most `most` steps. */
export function niceStep(span: number, most: number): number {
  if (!(span > 0) || most < 1) return 1;
  const rough = span / most;
  const power = BASE ** Math.floor(Math.log10(rough));
  const step = NICE_STEPS.map((each) => each * power).find((each) => each >= rough);
  return step ?? BASE * power;
}

/** Ticks from 0 to the first nice value at or over `max`: [0, 5, 10, 15] for 14 in 4 steps. Every
 * figure charted is counted in whole units (points, steps, hours, km, beats), so a step is 1 at least. */
export function ticksOf(max: number, most = 4): readonly number[] {
  const top = max > 0 ? max : 1;
  const step = Math.max(1, niceStep(top, most));
  const count = Math.ceil(top / step);
  return Array.from({ length: count + 1 }, (_, index) => round1(index * step));
}

/** The top of the y axis: the last tick, or a fixed most when the values never pass it. */
export function axisTop(max: number, fixed?: number): number {
  if (fixed !== undefined && max <= fixed) return fixed;
  return ticksOf(max).at(-1) ?? 1;
}

/** `count` x positions spread over the plot, ends on its edges; one sits in the middle. */
export function xPositions(count: number, plot: Plot): readonly number[] {
  if (count <= 0) return [];
  if (count === 1) return [round1(plot.left + plot.width / 2)];
  const step = plot.width / (count - 1);
  return Array.from({ length: count }, (_, index) => round1(plot.left + index * step));
}

/** The y position of a value on a plot whose axis runs from 0 at the foot to `top`. */
export function yOf(value: number, top: number, plot: Plot): number {
  const scale = scaleLinear([0, top], [plot.top + plot.height, plot.top]);
  const clamped = Math.min(Math.max(value, 0), top);
  return round1(scale(clamped));
}

/** "M x y L x y …", breaking the line where a point is missing; empty for no points. */
export function linePath(points: readonly (Point | null)[]): string {
  const parts = points.reduce<{ path: string[]; pen: boolean }>(
    (drawn, point) => {
      if (point === null) return { ...drawn, pen: false };
      const move = drawn.pen ? 'L' : 'M';
      return { path: [...drawn.path, `${move}${point.x} ${point.y}`], pen: true };
    },
    { path: [], pen: false },
  );
  return parts.path.join(' ');
}

/** The points in runs with none missing between them: each run is drawn as one line. */
export function runsOf(points: readonly (Point | null)[]): readonly (readonly Point[])[] {
  return points.reduce<readonly (readonly Point[])[]>((runs, point, index) => {
    if (point === null) return runs;
    const before = index === 0 ? null : (points[index - 1] ?? null);
    if (before === null) return [...runs, [point]];
    return [...runs.slice(0, -1), [...(runs.at(-1) ?? []), point]];
  }, []);
}

/** The area from each run of the line down to `foot`, closed; a point on its own has none. */
export function areaPath(points: readonly (Point | null)[], foot: number): string {
  return runsOf(points)
    .filter((run) => run.length > 1)
    .map((run) => {
      const line = run.map((point) => `L${point.x} ${point.y}`).join(' ');
      return `M${run[0]?.x ?? 0} ${foot} ${line} L${run.at(-1)?.x ?? 0} ${foot} Z`;
    })
    .join(' ');
}

/** The index of the x position nearest a touch; -1 with none. */
export function nearestIndex(x: number, xs: readonly number[]): number {
  return xs.reduce(
    (best, each, index) =>
      best === -1 || Math.abs(each - x) < Math.abs((xs[best] ?? 0) - x) ? index : best,
    -1,
  );
}

export type BarBox = Readonly<{ x: number; y: number; width: number; height: number }>;

/** Bars side by side over the plot, each `gap` apart, from the foot up to its value. */
export function barsOf(
  values: readonly (number | null)[],
  top: number,
  plot: Plot,
  gap: number,
): readonly BarBox[] {
  const count = values.length;
  if (count === 0) return [];
  const width = Math.max((plot.width - gap * (count - 1)) / count, 1);
  const foot = plot.top + plot.height;
  return values.map((value, index) => {
    const y = value === null ? foot : yOf(value, top, plot);
    return {
      x: round1(plot.left + index * (width + gap)),
      y,
      width: round1(width),
      height: round1(foot - y),
    };
  });
}

export type Segment = Readonly<{ start: number; length: number }>;

/** Parts laid end to end along `length` for a total of `most`: each part's start and length. */
export function stackOf(
  parts: readonly number[],
  most: number,
  length: number,
): readonly Segment[] {
  const scale = most > 0 ? length / most : 0;
  return parts.reduce<Segment[]>((laid, part) => {
    const start = laid.length === 0 ? 0 : (laid.at(-1)?.start ?? 0) + (laid.at(-1)?.length ?? 0);
    return [...laid, { start: round1(start), length: round1(Math.max(part, 0) * scale) }];
  }, []);
}
