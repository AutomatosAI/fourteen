// When the picture of the week is offered (PRD-004 US-407), pure. Today offers "Your week, wrapped"
// from the round-up on: 19:00 on the week's last day, on the phone's clock (as "Dry today?" reads
// it). Me offers it any day: "Share your week so far" until then, "Your week, wrapped" after. Both
// only with a week to show, and only from a Today read today: a picture never goes out with an
// earlier day's week under this day's words.

import { readOnSameDay } from '../today/dry-card';
import type { Today } from '../today/schemas';

/** The round-up's hour on a week's last day (docs/api.md, the Sunday round-up). */
export const ROUND_UP_HOUR = 19;

export type WrappedOffer = Readonly<{
  /** The week is done: the words are "wrapped", not "so far". */
  finished: boolean;
  /** Today shows its card. */
  onToday: boolean;
}>;

/** What to offer for the week Today holds, or null for nothing (no week, or an earlier day's). */
export function wrappedOffer(today: Today, nowMs: number, readAtMs: number): WrappedOffer | null {
  const week = today.week;
  if (week === null || !readOnSameDay(nowMs, readAtMs)) return null;
  const past = today.date > week.endsOn;
  const roundUp = today.date === week.endsOn && new Date(nowMs).getHours() >= ROUND_UP_HOUR;
  return { finished: past || roundUp, onToday: roundUp };
}
