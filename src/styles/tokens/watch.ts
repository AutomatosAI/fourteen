// The Apple Watch's own colours (watch standard W2.7): the ground is black in every look and at every
// hour, so its greys are chosen on black and are the same in all four looks. What a look brings, its
// accent and its crown, is worked out in src/watch/look/paint.ts.

export const WATCH_INK = Object.freeze({
  ground: '#000000',
  onAccent: '#000000',
  full: '#FFFFFF',
  /** The quiet half of a sentence in two tones. */
  quiet: '#A8A8AE',
  secondButton: '#333338',
  row: '#222226',
  /** The line round a lamp that is not lit, and what is inside it. */
  unlitLine: '#77777E',
  unlitHole: '#161618',
  /** What is behind the arc of the time left. */
  track: '#2C2C30',
  /** The wrist down: the figures, the words and the lines. */
  downFull: '#A3A3A9',
  downQuiet: '#808087',
  downLine: '#626269',
} as const);

export type WatchInkName = keyof typeof WATCH_INK;

/** How much white the top of a lit lamp has, and how much of the accent is left with the wrist down. */
export const LAMP_TOP_WHITE = 0.3;
export const DOWN_SHARE = 0.62;
