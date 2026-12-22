// The drawn switch's shape and motion, pure: the app draws its own track and thumb (Switch.tsx) in
// the system switch's size (51 by 31, switch-model.ts NATIVE_SWITCH_SIZE), and the thumb crosses its
// 20 pt in 160 ms (key-motion.ts onOff, PRD-008). Every function here is a worklet, so Reanimated
// runs the same code on the UI thread that the tests run in Node. At rest the thumb sits hard at its
// end, so on and off read at a glance: the thumb's side, the track's fill and the word beside it.

import { NATIVE_SWITCH_SIZE } from './switch-model';

export const SWITCH_SHAPE = Object.freeze({
  width: NATIVE_SWITCH_SIZE.width,
  height: NATIVE_SWITCH_SIZE.height,
  /** The gap between the thumb and the track's edge. */
  inset: 2,
});

/** The thumb's size at rest: the track's height less the gap above and below. */
export const THUMB_SIZE = SWITCH_SHAPE.height - SWITCH_SHAPE.inset * 2;

/** How far the thumb's left edge moves from off to on. */
export const THUMB_TRAVEL = SWITCH_SHAPE.width - THUMB_SIZE - SWITCH_SHAPE.inset * 2;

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

/** How far the thumb is moved from its place at the off end, at a progress: never off the track. */
export function thumbOffset(progress: number): number {
  'worklet';
  return clampProgress(progress) * THUMB_TRAVEL;
}
