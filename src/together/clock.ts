// The room's clock (docs/api.md, "Train together"): a phone counts from the server's `now` and
// `startsAt`, never from its own. What is kept is the difference between the two clocks. An answer's
// `now` is older by the time it arrives, so a sample is never more than the true difference: the
// greatest seen is the closest, unless one is far from it, which is the phone's clock being set
// (the newer then stands). Pure: every moment is handed in.

/** Samples this far apart are a clock that was set, not a slow answer. */
export const CLOCK_SET_MS = 30_000;
/** A phone this close to the start when it looks is on time, and counts from the start itself. */
export const ON_TIME_MS = 3_000;
const MS = 1_000;

/** Server's clock less the phone's, after one more answer; `kept` when the answer says nothing. */
export function nextOffset(kept: number | null, serverNow: string, readAt: number): number | null {
  const sample = Date.parse(serverNow) - readAt;
  if (!Number.isFinite(sample) || readAt <= 0) return kept;
  if (kept === null || Math.abs(sample - kept) > CLOCK_SET_MS) return sample;
  return Math.max(kept, sample);
}

/** A moment of the server's, on the phone's clock. */
export function onPhoneClock(serverMoment: string, offset: number): number {
  return Date.parse(serverMoment) - offset;
}

/** Whole seconds until the start, rounded up; 0 once it has come. */
export function secondsToStart(startsLocal: number, now: number): number {
  return Math.max(0, Math.ceil((startsLocal - now) / MS));
}

/** When a player begins: at the start when on time, else from the first move now. */
export function beginAt(startsLocal: number, now: number): number {
  return now - startsLocal <= ON_TIME_MS ? startsLocal : now;
}
