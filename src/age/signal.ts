// The store's age signal (PRD-003 US-309): what the phone's store says, and what the app does with
// it. Fourteen is for 18 and over and never asks an age; where the store can say (Apple's Declared
// Age Range on iOS 26 and later, Google's Play Age Signals), the app listens, once, between "Who
// it's for" and sign-up. Pure: the platforms' readers (read.ts) turn each answer into a reading, and
// decideAge turns a reading into one of three outcomes. Only a range whose top is under 18 stops the
// app; a declined sheet, a failure, a phone too old to ask and a range with no bounds are no answer,
// and not knowing is never treated as a no. A phone the store has already called under 18 is the one
// exception: it stays stopped until the store says 18 or over (decideWithMark). Nothing here is sent
// or logged (never-sent.test.ts).

/** The age the app is for: the threshold asked of Apple, and the line a range's top must reach. */
export const ADULT_AGE = 18;

/** What the store answered, in the app's words. */
export type AgeReading =
  /** A range: either bound may be missing (Apple's 18+ has no top; Play's UNKNOWN has neither). */
  | {
      readonly kind: 'range';
      readonly lowerBound: number | null;
      readonly upperBound: number | null;
    }
  /** The person declined Apple's sheet. */
  | { readonly kind: 'declined' }
  /** The store could not answer: not signed in, not installed from Play, no service, a timeout. */
  | { readonly kind: 'failed' }
  /** The phone cannot ask: an iPhone before iOS 26. */
  | { readonly kind: 'unsupported' };

/** What the app does: stop at "Fourteen is for 18 and over", or carry on (with or without an answer). */
export type AgeDecision = 'under-18' | 'no-answer' | 'carry-on';

const isAge = (value: number | null): value is number =>
  value !== null && Number.isFinite(value) && value >= 0;

/**
 * The one rule: under 18 only when the store says the top of the person's range is under 18. A range
 * that starts at 18 is an adult's whatever its top, so that is read first.
 */
export function decideAge(reading: AgeReading): AgeDecision {
  if (reading.kind !== 'range') return 'no-answer';
  if (isAge(reading.lowerBound) && reading.lowerBound >= ADULT_AGE) return 'carry-on';
  if (isAge(reading.upperBound) && reading.upperBound < ADULT_AGE) return 'under-18';
  return 'no-answer';
}

/**
 * The same rule on a phone that may hold the mark (mark.ts). Once stopped, only a clear 18 or over
 * lets the person on: no answer keeps the stop, so no network and a declined sheet do not lift it.
 */
export function decideWithMark(reading: AgeReading, marked: boolean): AgeDecision {
  const decision = decideAge(reading);
  return marked && decision === 'no-answer' ? 'under-18' : decision;
}

/** True when the app may go on to sign-up. */
export function mayCarryOn(decision: AgeDecision): boolean {
  return decision !== 'under-18';
}
