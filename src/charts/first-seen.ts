// The first time a bar or a ring is seen (PRD-008), pure: it fills from empty once, in 400 ms, and
// never again while the app is open. Which have been seen is kept here by name; what counts as on
// screen is worked out here from where the drawing is in the window.

import { KEY_MOTION } from '../ui/key-motion';

const seen = new Set<string>();

export function wasSeen(name: string): boolean {
  return seen.has(name);
}

export function markSeen(name: string): void {
  seen.add(name);
}

export type InWindow = Readonly<{ y: number; height: number }>;

/** True when the drawing's middle is inside the window. A place that is not a number is on screen. */
export function onScreen({ y, height }: InWindow, windowHeight: number): boolean {
  const middle = y + height / 2;
  if (!Number.isFinite(middle)) return true;
  return height > 0 && middle >= 0 && middle <= windowHeight;
}

/** How full the drawing is this long after it was first seen, 0 to 1: quick, then easing in. */
export function filledAfter(elapsed: number): number {
  const at = Math.min(Math.max(elapsed / KEY_MOTION.firstSeen, 0), 1);
  return 1 - (1 - at) ** 3;
}
