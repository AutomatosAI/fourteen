// The rings as numbers: a progress ring (how much of a target is done, drawn round from the top)
// and the dot ring (a week score's dots bent round into a circle, the first at the top, lit in
// order clockwise). Pure: the components (ProgressRing.tsx, DotRing.tsx) draw only what these give,
// and each figure is the server's, or a count of the server's own list, handed in as it came.

import { columnsOf, DOT_PITCH_MIN } from '../today/dot-numerals';
import { round1 } from './geometry';

const TOP = -Math.PI / 2;
const TURN = Math.PI * 2;

/** How much of a ring is drawn, 0 to 1: whole past the target; whole for anything over none. */
export function shareOf(done: number, target: number): number {
  if (!(done > 0)) return 0;
  return target > 0 ? Math.min(done / target, 1) : 1;
}

export type RingBox = Readonly<{
  centre: number;
  radius: number;
  /** The whole way round, and the part of it drawn. */
  around: number;
  drawn: number;
}>;

/** A ring inside a box `size` square, its line `stroke` wide and wholly inside the box. */
export function ringOf(size: number, stroke: number, share: number): RingBox {
  const radius = Math.max((size - stroke) / 2, 0);
  const around = TURN * radius;
  const kept = Math.min(Math.max(share, 0), 1);
  return {
    centre: size / 2,
    radius: round1(radius),
    around: round1(around),
    drawn: round1(around * kept),
  };
}

const NEAR_WHOLE = 0.999;

/**
 * The part of a ring drawn, clockwise from the top, as an SVG path; empty for none. A whole ring is
 * two halves, as an arc that ends where it starts draws nothing. A path and not a turned dash, so a
 * fill from the top down stays from the top down.
 */
export function arcPath(centre: number, radius: number, share: number): string {
  const held = Math.min(Math.max(share, 0), 1);
  // so near whole that its two ends round to one point, which would draw nothing
  const kept = held > NEAR_WHOLE ? 1 : held;
  if (kept === 0 || radius <= 0) return '';
  const at = (part: number) => {
    const angle = TOP + TURN * part;
    return `${round1(centre + radius * Math.cos(angle))} ${round1(centre + radius * Math.sin(angle))}`;
  };
  const arc = (to: number, large: 0 | 1) => `A${radius} ${radius} 0 ${large} 1 ${at(to)}`;
  return kept === 1
    ? `M${at(0)}${arc(0.5, 0)}${arc(1, 0)}`
    : `M${at(0)}${arc(kept, kept > 0.5 ? 1 : 0)}`;
}

export type RingDot = Readonly<{ x: number; y: number; r: number; lit: boolean }>;

/** A dot's part of the room it is given round the ring: the rest is the gap to the next. */
const DOT_PART = 0.74;
/** An unlit dot beside a lit one, as the dot numerals have them (DotNumber.tsx). */
const UNLIT_PART = 0.8;
/** The widest a dot may be, as a part of the box: a ring of few dots stays a ring. */
const WIDEST = 0.14;

/**
 * `count` dots round a box `size` square, the first at the top, `lit` of them lit clockwise. The
 * dots touch neither each other nor the box's edge.
 */
export function dotRingOf(count: number, lit: number, size: number): readonly RingDot[] {
  if (count <= 0 || size <= 0) return [];
  // the widest dot that leaves a gap: its centre sits half a dot inside the box's edge
  const half = Math.sin(Math.PI / Math.max(count, 2));
  const fits = (size * half * DOT_PART) / (1 + half * DOT_PART);
  const dot = Math.min(fits, size * WIDEST);
  const radius = (size - dot) / 2;
  return Array.from({ length: count }, (_, index) => {
    const angle = TOP + (TURN * index) / count;
    const on = index < lit;
    return {
      x: round1(size / 2 + radius * Math.cos(angle)),
      y: round1(size / 2 + radius * Math.sin(angle)),
      r: round1((dot / 2) * (on ? 1 : UNLIT_PART)),
      lit: on,
    };
  });
}

/** The square inside the dots, for the figure in the middle. */
export function insideOf(dots: readonly RingDot[], size: number): number {
  const top = dots[0];
  if (top === undefined) return 0;
  const radius = size / 2 - top.y - top.r;
  return round1(Math.max(radius, 0) * Math.SQRT2);
}

/** How much of the middle the score's digits take, side to side. */
const DIGITS_PART = 0.86;
/** Two digits' room: a score of one digit is drawn at the same size as one of two. */
const WIDEST_SCORE = 10;

/** The dot numerals' pitch for a score in the middle of a ring this size. */
export function pitchInside(outOf: number, size: number): number {
  const inside = insideOf(dotRingOf(outOf, 0, size), size);
  return Math.max((inside * DIGITS_PART) / columnsOf(WIDEST_SCORE), DOT_PITCH_MIN);
}
