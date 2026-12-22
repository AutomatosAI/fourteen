// The player's dial as numbers (PRD-008), pure: a raised disc with a groove round it that holds the
// arc of the time left, and a raised face inside with the count in dots. A move in reps, and the
// finish's minutes, have the face alone. Dial.tsx draws it.

import { columnsOf, DOT_PITCH_MIN } from '../today/dot-numerals';

export type DialSize = Readonly<{
  /** The whole disc, the face inside it, and the dots' pitch where the count is two figures. */
  disc: number;
  face: number;
  pitch: number;
  /** From the disc's edge to the groove, the arc's middle line, and how thick the arc is. */
  inset: number;
  radius: number;
  arc: number;
}>;

export type FaceSize = Readonly<{ box: number; face: number; pitch: number }>;

export type PlayerSize = Readonly<{ dial: DialSize; reps: FaceSize }>;

export const PLAYER_SIZES: Readonly<Record<'large' | 'small', PlayerSize>> = Object.freeze({
  large: {
    dial: { disc: 330, face: 258, pitch: 16, inset: 10, radius: 142, arc: 17 },
    reps: { box: 240, face: 206, pitch: 14 },
  },
  small: {
    dial: { disc: 228, face: 172, pitch: 11, inset: 10, radius: 95, arc: 9 },
    reps: { box: 192, face: 172, pitch: 11 },
  },
});

/** The finish's minutes. */
export const FINISH_FACE: FaceSize = Object.freeze({ box: 222, face: 190, pitch: 12 });

/** How much wider than the arc its glow is. */
export const ARC_GLOW_WIDER = 7;

/** The screen's own sides, 16 pt each, and the least height the large dial leaves its words. */
const SIDES = 32;
const LARGE_LEAST_HEIGHT = 700;

export function playerSizeFor(window: Readonly<{ width: number; height: number }>) {
  const fits = window.width >= PLAYER_SIZES.large.dial.disc + SIDES;
  return fits && window.height >= LARGE_LEAST_HEIGHT ? 'large' : 'small';
}

/** The part of a face's width a count may take. */
const COUNT_PART = 0.78;

/** The dots' pitch for a count: its size's own, closer for more figures, never under the least. */
export function pitchOn(face: number, pitch: number, value: number): number {
  const fits = Math.floor((face * COUNT_PART) / columnsOf(value));
  return Math.max(DOT_PITCH_MIN, Math.min(pitch, fits));
}
