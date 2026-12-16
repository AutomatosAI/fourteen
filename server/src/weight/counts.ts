// The figure that counts on the weight board (PRD-003 US-303; docs/api.md, "Share as percent"). Pure.
//
// The phone sends one figure: the person's percent change in weight since the season's first day
// (from -30 to 30, one decimal at most). Kilos never reach the server. Everything here is in whole
// tenths of a percent, so -2.4 is -24 and no sum drifts as binary fractions do.
//
// The rule, R4: in a week (the season's weeks) the figure can go down by at most 1.0 from where it
// stood when the last week with an update ended, and in the person's first week of sharing from 0.
// A rise counts at once and in full. It never goes below -5.0 in a season. A week with no update
// gives nothing to use later. Turning sharing off deletes the figures, so turning it on again starts
// from 0: nothing is gained by it. A new season starts from 0 too.
//
// What is kept (weight_shares): `counts`, `base` (where the figure stood when the last week with an
// update before `week` ended) and `week`. Never the percent sent.

/** The percent a person may send, in tenths: from -30.0 to 30.0. */
export const PERCENT_MAX_TENTHS = 300;
/** The most the figure can go down in a week, in tenths. */
export const DOWN_A_WEEK_TENTHS = 10;
/** The figure never counts below this in a season, in tenths. */
export const FLOOR_TENTHS = -50;
/** A decimal is "one decimal at most" when it is this close to a whole number of tenths. */
const TENTHS_EPSILON = 1e-9;
const TENTHS = 10;

export type Share = Readonly<{
  seasonId: string;
  /** The first day, in its season, of the week of the last update. */
  week: string;
  /** The figure that counts, in tenths. */
  counts: number;
  /** Where the figure stood when the last week with an update before `week` ended, in tenths. */
  base: number;
}>;

export type Sent = Readonly<{ seasonId: string; week: string; tenths: number }>;

/** The percent as whole tenths, or null when it has more than one decimal or is out of range. */
export function tenthsOf(percent: number): number | null {
  if (!Number.isFinite(percent)) return null;
  const tenths = Math.round(percent * TENTHS);
  if (Math.abs(percent * TENTHS - tenths) > TENTHS_EPSILON) return null;
  return Math.abs(tenths) <= PERCENT_MAX_TENTHS ? tenths : null;
}

/** Tenths as the percent the API answers with: -16 is -1.6. */
export function percentOf(tenths: number): number {
  return tenths / TENTHS;
}

/** Where the figure starts from in the sent week: 0 in a first week of sharing or a new season; in
 * the week of the last update, the same start as then; in a later week, where the last one left it. */
function baseFor(previous: Share | null, sent: Sent): number {
  if (previous === null || previous.seasonId !== sent.seasonId) return 0;
  return sent.week > previous.week ? previous.counts : previous.base;
}

/** The share after an update: the figure that counts, and what is kept to work out the next. */
export function nextShare(previous: Share | null, sent: Sent): Share {
  const base = baseFor(previous, sent);
  const counts = Math.max(sent.tenths, base - DOWN_A_WEEK_TENTHS, FLOOR_TENTHS);
  return { seasonId: sent.seasonId, week: sent.week, counts, base };
}
