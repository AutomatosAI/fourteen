// The drawn switch's shape and motion, pure: the app draws its own track and thumb (Switch.tsx) in
// the system switch's size (51 by 31, switch-model.ts NATIVE_SWITCH_SIZE), with the thumb moved by
// a spring and stretched a little while it moves, the elastic switch. Every function here is a
// worklet, so Reanimated runs the same code on the UI thread that the tests run in Node.
//
// The thumb's place is the spring's progress, 0 off to 1 on, held inside the track: an overshoot
// never pushes the thumb past its end, it shows as a small second stretch while it settles. At
// rest (0 or 1) the thumb is round and sits hard at its end, so on and off read at a glance: the
// thumb's side, the track's colour (switch-model.ts switchPaint) and the word beside it.

import { NATIVE_SWITCH_SIZE } from './switch-model';

export const SWITCH_SHAPE = Object.freeze({
  width: NATIVE_SWITCH_SIZE.width,
  height: NATIVE_SWITCH_SIZE.height,
  /** The gap between the thumb and the track's edge. */
  inset: 2,
  /** How much wider the thumb is at the middle of its travel. */
  stretch: 7,
});

/** The thumb's size at rest: the track's height less the gap above and below. */
export const THUMB_SIZE = SWITCH_SHAPE.height - SWITCH_SHAPE.inset * 2;

/** How far the thumb's left edge moves from off to on. */
export const THUMB_TRAVEL = SWITCH_SHAPE.width - THUMB_SIZE - SWITCH_SHAPE.inset * 2;

/** The spring the thumb moves on: a quick move with a visible, short overshoot. */
export const SWITCH_SPRING = Object.freeze({ damping: 14, stiffness: 260, mass: 0.8 });

/** The progress the switch rests at for a value. */
export function switchTarget(on: boolean): number {
  'worklet';
  return on ? 1 : 0;
}

/** The progress held to 0 to 1; anything that is not a number is off. */
export function clampProgress(progress: number): number {
  'worklet';
  if (!Number.isFinite(progress)) return 0;
  return Math.min(1, Math.max(0, progress));
}

export type ThumbFrame = Readonly<{ left: number; width: number }>;

/**
 * Where the thumb is drawn at a progress: its left edge and its width. It is round at either end
 * and widest at the middle of its travel, growing about its own centre, and never leaves the track.
 */
export function thumbFrame(progress: number): ThumbFrame {
  'worklet';
  const at = clampProgress(progress);
  const stretch = SWITCH_SHAPE.stretch * (1 - Math.abs(2 * at - 1));
  const centre = SWITCH_SHAPE.inset + THUMB_SIZE / 2 + at * THUMB_TRAVEL;
  return { left: centre - (THUMB_SIZE + stretch) / 2, width: THUMB_SIZE + stretch };
}

export type ThumbTransform = Readonly<{
  transform: readonly [Readonly<{ translateX: number }>, Readonly<{ scaleX: number }>];
}>;

/**
 * The same frame as a transform on a thumb drawn at rest at the off end (left = inset, width =
 * THUMB_SIZE): moved by translateX and stretched by scaleX about its centre. A transform is drawn
 * by the compositor, so a moving thumb never asks for a layout on each frame.
 */
export function thumbTransform(progress: number): ThumbTransform {
  'worklet';
  const { left, width } = thumbFrame(progress);
  const centre = left + width / 2;
  const restCentre = SWITCH_SHAPE.inset + THUMB_SIZE / 2;
  return { transform: [{ translateX: centre - restCentre }, { scaleX: width / THUMB_SIZE }] };
}
