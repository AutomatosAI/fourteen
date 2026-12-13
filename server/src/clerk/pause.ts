// A short pause after Clerk fails to answer. While Clerk is down, every check would make the
// library fetch the keys again and retry, so after one such failure the next PAUSE_AFTER_FAULT_MS
// answer unavailable without a call, then the next check tries again. One per replica.

export const PAUSE_AFTER_FAULT_MS = 5000;

export type Pause = Readonly<{
  /** True while a pause is on. */
  active: () => boolean;
  /** Starts a pause from now. */
  start: () => void;
}>;

export function pauseOf(now: () => number, pauseMs: number = PAUSE_AFTER_FAULT_MS): Pause {
  let until = Number.NEGATIVE_INFINITY; // the one value this pause owns
  return Object.freeze({
    active: () => now() < until,
    start: () => {
      until = now() + pauseMs;
    },
  });
}
