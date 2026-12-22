// The lit drawings' numbers, pure (PRD-008): the light is straight above, so a hole is dark at its
// top and its lower lip catches the light, and a lamp is brightest near its top and glows round
// itself. Lamps.tsx draws them. A colour a caller hands a chart is lit when it is one the look
// lights (a session, a dry day, the crown); any other is drawn as it is.

import type { ColourScheme, FourteenRoles, LitName, LitPair, Relief } from '../styles/tokens';

/** A dot's radius as a part of its pitch: a hole, and a lamp, which fills its hole and a little more. */
export const HOLE_PART = 0.33;
export const LAMP_PART = 0.41;
/** A lamp's glow, as a part of its radius; it falls outside a dot's own box by this much more. */
export const GLOW_PART = 1.9;

type Stops = readonly (readonly [offset: number, strength: number])[];

export type LampSpec = Readonly<{
  /** Where a hole's fill has reached the well's colour, from its top. */
  holeEnds: number;
  /** The lip of a hole, and of a trough, in the edge colour: strongest where the light lands. */
  lip: Stops;
  troughLip: Stops;
  /** How strong a glow is: round a dot, behind a bar, behind an arc. */
  dotGlow: number;
  barGlow: number;
  arcGlow: number;
}>;

export const LAMPS: Readonly<Record<ColourScheme, LampSpec>> = Object.freeze({
  dark: {
    holeEnds: 0.75,
    lip: [
      [0.35, 0],
      [1, 1],
    ],
    troughLip: [
      [0, 0.15],
      [1, 1],
    ],
    dotGlow: 0.5,
    barGlow: 0.2,
    arcGlow: 0.3,
  },
  light: {
    holeEnds: 0.6,
    lip: [
      [0, 1],
      [0.65, 0],
    ],
    troughLip: [
      [0, 1],
      [1, 0.15],
    ],
    dotGlow: 0.2,
    barGlow: 0.12,
    arcGlow: 0.18,
  },
});

/** Where a glow starts to fade, from its middle: under the lamp itself. */
export const GLOW_FROM = 0.45;
/** Where a trough's fill has reached the well's colour. */
export const TROUGH_ENDS = 0.6;
/** How far a bar's glow reaches past the bar. */
export const BAR_GLOW = 3;

const LIP_PART = 0.2;
const LIP_LEAST = 0.8;

/** A hole's lip: a fifth of its radius, and never too thin to see. */
export function lipOf(radius: number): number {
  return Math.max(radius * LIP_PART, LIP_LEAST);
}

/** How far a lamp's glow falls outside its pitch: the room a drawing keeps round itself. */
export function glowRoom(pitch: number): number {
  return Math.ceil(pitch * (LAMP_PART * GLOW_PART - 0.5));
}

const LIT: readonly LitName[] = ['session', 'dry', 'crown'];

/** The two ends of a lit part's fill: the look's own for a colour it lights, else the colour flat. */
export function litPairOf(colour: string, roles: FourteenRoles, relief: Relief): LitPair {
  const name = LIT.find((each) => roles[each] === colour);
  return name === undefined ? { top: colour, bottom: colour } : relief.lit[name];
}

/** The room between two parts of a stacked bar, and inside its trough. */
export const PART_GAP = 2;
const TROUGH_INSET = 1.5;

export type LaidPart = Readonly<{ x: number; width: number }>;

/**
 * The parts of a stacked bar inside its trough: laid end to end in proportion, a gap between two,
 * held inside the trough's own line. A part too small to draw is left out by its width, 0.
 */
export function partsIn(
  segments: readonly Readonly<{ start: number; length: number }>[],
  whole: number,
): readonly LaidPart[] {
  const inside = Math.max(whole - TROUGH_INSET * 2, 0);
  const scale = whole > 0 ? inside / whole : 0;
  return segments.map((segment, index) => {
    if (segment.length <= 0) return { x: 0, width: 0 };
    const last = segments.slice(index + 1).every((each) => each.length <= 0);
    const width = segment.length * scale - (last ? 0 : PART_GAP);
    return { x: TROUGH_INSET + segment.start * scale, width: Math.max(width, 1) };
  });
}

/** The end of a race line: its circle's middle, kept clear of its neighbours. */
export const END_SIZE = 23;

/**
 * Where each line's end circle sits, given where the lines end: as near its own line as it can be
 * with no circle over another, inside `top` to `foot`; none at all where they would not fit.
 */
export function spreadEnds(
  ends: readonly number[],
  top: number,
  foot: number,
): readonly number[] | null {
  const half = END_SIZE / 2;
  if (ends.length * END_SIZE > foot - top) return null;
  const order = ends.map((y, index) => ({ y, index })).sort((a, b) => a.y - b.y);
  const down = order.reduce<readonly number[]>((placed, { y }) => {
    const least = placed.length === 0 ? top + half : (placed.at(-1) ?? 0) + END_SIZE;
    return [...placed, Math.max(y, least)];
  }, []);
  const up = [...down].reverse().reduce<readonly number[]>((placed, y) => {
    const most = placed.length === 0 ? foot - half : (placed.at(-1) ?? 0) - END_SIZE;
    return [...placed, Math.min(y, most)];
  }, []);
  const settled = [...up].reverse();
  return ends.map((_, index) => settled[order.findIndex((each) => each.index === index)] ?? 0);
}
