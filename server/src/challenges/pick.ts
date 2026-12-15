// Which challenge a group gets for a week, and which one a swap gives (PRD-002 US-206). Pure and
// deterministic: the pick is worked out from the group's id and the week's first day in the season alone, so two
// servers setting the same week pick the same one (and the database keeps the first: the row is the
// claim). Never the same one twice running: last week's kind is left out. A week that has no
// Saturday or no Sunday in the season never gets weekend_double.

import { createHash } from 'node:crypto';

import { CHALLENGE_KINDS, type ChallengeKind } from './kinds.js';
import { CHALLENGE_DAYS_MIN, daysIn, weekdayOf, type Span } from './score.js';

const SATURDAY = 5;
const SUNDAY = 6;
const DAYS_PER_WEEK = 7;

/** Whether a week of the season has a challenge: five days or more of it in the season. */
export const takesChallenge = (span: Span): boolean => daysIn(span) >= CHALLENGE_DAYS_MIN;

function hasWeekend(span: Span): boolean {
  const days = Array.from({ length: daysIn(span) }, (_, index) => index);
  const weekdays = new Set(days.map((offset) => (weekdayOf(span.startsOn) + offset) % DAYS_PER_WEEK));
  return weekdays.has(SATURDAY) && weekdays.has(SUNDAY);
}

/** The kinds a week can have, in the list's order. */
export function eligibleKinds(span: Span): ChallengeKind[] {
  return CHALLENGE_KINDS.filter((kind) => kind !== 'weekend_double' || hasWeekend(span));
}

function seedOf(groupId: string, weekStartsOn: string): number {
  return createHash('sha256').update(`${groupId}:${weekStartsOn}`).digest().readUInt32BE(0) >>> 0;
}

/** The week's challenge: the same for the same group and week, never last week's. */
export function pickKind(groupId: string, weekStartsOn: string, span: Span, previous: ChallengeKind | null): ChallengeKind {
  const candidates = eligibleKinds(span).filter((kind) => kind !== previous);
  const pool = candidates.length > 0 ? candidates : eligibleKinds(span);
  return pool[seedOf(groupId, weekStartsOn) % pool.length] ?? 'four_days';
}

/** The swap: the next kind on the list after the current one that the week can have, that is not
 * last week's; null when there is none. */
export function swapKind(current: ChallengeKind, span: Span, previous: ChallengeKind | null): ChallengeKind | null {
  const eligible = new Set(eligibleKinds(span));
  const start = CHALLENGE_KINDS.indexOf(current);
  for (let step = 1; step < CHALLENGE_KINDS.length; step += 1) {
    const kind = CHALLENGE_KINDS[(start + step) % CHALLENGE_KINDS.length];
    if (kind !== undefined && eligible.has(kind) && kind !== previous) return kind;
  }
  return null;
}
