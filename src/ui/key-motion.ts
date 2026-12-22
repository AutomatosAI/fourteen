// How the shared controls move (PRD-008), pure numbers: a key sinks 2 pt and comes back up, the
// chosen part of a switch slides, a switch's thumb crosses, a bar fills the first time it is seen.
// Under Reduce Motion each is drawn at its end at once.

/** How far a held key sinks, in points. */
export const KEY_SINK = 2;

export const KEY_MOTION = Object.freeze({
  down: 80,
  up: 120,
  /** The chosen part of a switch, and the chosen place on the tab bar. */
  slide: 180,
  /** The on/off switch's thumb. */
  onOff: 160,
  /** The rest clock filling again. */
  restRefill: 240,
  /** A bar or a ring, once, the first time it is seen. */
  firstSeen: 400,
});

/** A key's Yes, and the week it changes: when each starts after the press, and how long it takes. */
export const YES_MOTION = Object.freeze({
  markDelay: 120,
  mark: 160,
  markFrom: 0.8,
  scoreDelay: 280,
  score: 120,
  card: 200,
});

/** How long a key takes to reach where it is going; none at all under Reduce Motion. */
export function sinkTime(pressed: boolean, still: boolean): number {
  if (still) return 0;
  return pressed ? KEY_MOTION.down : KEY_MOTION.up;
}
