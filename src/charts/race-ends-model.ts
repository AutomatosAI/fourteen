// Where the end circles of a race's lines sit (PRD-008), pure. RaceEnds.tsx draws them.

import type { Point } from './geometry';
import { GUTTER } from './model';

/** A circle's width at the phone's usual text size, and the gap kept under it. */
const DISC = 22;
const GAP = 1;
/** From the last point to its circle. */
export const REACH = 12;

/** The chart at its usual height, and the tallest it grows to for its circles. */
export const RACE_HEIGHT = 214;
const TALLEST = 320;

/** A circle grows with the phone's text, as the letter in it does. */
export function discSize(fontScale: number): number {
  return Math.round(DISC * Math.max(fontScale, 1));
}

/** The room the circles and their short lines need on the right. */
export function endsRoom(fontScale: number): number {
  return discSize(fontScale) + REACH + 1;
}

/**
 * How tall a race of this many lines is drawn, and whether each line ends in its circle: the chart
 * grows until they all fit; past its tallest none is drawn, in the chart or in its legend.
 */
export function raceFrame(count: number, fontScale: number) {
  const needed = count * (discSize(fontScale) + GAP) + GUTTER.top + GUTTER.bottom;
  const circles = needed <= TALLEST;
  return { circles, height: circles ? Math.max(RACE_HEIGHT, needed) : RACE_HEIGHT };
}

export type RaceEnd = Readonly<{
  key: string;
  initial: string;
  colour: string;
  /** The person's own: its circle is filled. */
  strong: boolean;
}>;

export type PlacedEnd = RaceEnd & Readonly<{ from: Point; y: number }>;

/**
 * Where each line's end circle sits, given where the lines end: as near its own line as it can be
 * with no circle (`size` tall, its gap in it) over another, inside `top` to `foot`; none at all
 * where they would not fit.
 */
export function spreadEnds(
  ends: readonly number[],
  top: number,
  foot: number,
  size: number,
): readonly number[] | null {
  const half = size / 2;
  if (ends.length * size > foot - top) return null;
  const order = ends.map((y, index) => ({ y, index })).sort((a, b) => a.y - b.y);
  const down = order.reduce<readonly number[]>((placed, { y }) => {
    const least = placed.length === 0 ? top + half : (placed.at(-1) ?? 0) + size;
    return [...placed, Math.max(y, least)];
  }, []);
  const up = [...down].reverse().reduce<readonly number[]>((placed, y) => {
    const most = placed.length === 0 ? foot - half : (placed.at(-1) ?? 0) - size;
    return [...placed, Math.min(y, most)];
  }, []);
  const settled = [...up].reverse();
  return ends.map((_, index) => settled[order.findIndex((each) => each.index === index)] ?? 0);
}

/** Each line that reaches the last point, with where its circle sits; none where they do not fit. */
export function placeEnds(
  ends: readonly RaceEnd[],
  lastPoint: (key: string) => Point | null,
  foot: number,
  disc: number,
): readonly PlacedEnd[] {
  const reaching = ends.flatMap((end) => {
    const from = lastPoint(end.key);
    return from === null ? [] : [{ ...end, from }];
  });
  const ys = spreadEnds(
    reaching.map((end) => end.from.y),
    0,
    foot,
    disc + GAP,
  );
  if (ys === null) return [];
  return reaching.map((end, index) => ({ ...end, y: ys[index] ?? end.from.y }));
}
