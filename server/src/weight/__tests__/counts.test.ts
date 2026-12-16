// The figure that counts on the weight board, from docs/api.md "Share as percent": a table of
// updates in order, each with the figure the board shows after it. All in tenths, so no sum drifts.

import { describe, expect, it } from 'vitest';

import { nextShare, percentOf, tenthsOf, type Share } from '../counts.js';

const SEASON = 'season-a';
const NEXT_SEASON = 'season-b';
const WEEK = ['2027-01-04', '2027-01-11', '2027-01-18', '2027-01-25', '2027-02-01', '2027-02-08'] as const;

type Update = Readonly<{ week: string; percent: number | 'off'; season?: string; counts: number | null }>;

/** Runs the updates in order from nothing shared; 'off' deletes the share, as stopping does. */
function countsAfter(updates: readonly Update[]): ReadonlyArray<number | null> {
  return updates.reduce<{ share: Share | null; seen: ReadonlyArray<number | null> }>(
    (state, update) => {
      if (update.percent === 'off') return { share: null, seen: [...state.seen, null] };
      const tenths = tenthsOf(update.percent);
      if (tenths === null) throw new Error('a percent the route would refuse');
      const share = nextShare(state.share, { seasonId: update.season ?? SEASON, week: update.week, tenths });
      return { share, seen: [...state.seen, percentOf(share.counts)] };
    },
    { share: null, seen: [] },
  ).seen;
}

const CASES: ReadonlyArray<Readonly<{ name: string; updates: readonly Update[] }>> = [
  {
    name: "the contract's example: -0.6, -2.4 a week later, -2.4 two weeks on, then -1.9",
    updates: [
      { week: WEEK[0], percent: -0.6, counts: -0.6 },
      { week: WEEK[1], percent: -2.4, counts: -1.6 },
      { week: WEEK[3], percent: -2.4, counts: -2.4 },
      { week: WEEK[4], percent: -1.9, counts: -1.9 },
    ],
  },
  {
    name: 'a first week of sharing goes down at most 1.0 from 0',
    updates: [{ week: WEEK[0], percent: -4.0, counts: -1.0 }],
  },
  {
    name: 'updates in the same week all start from where the last week left it',
    updates: [
      { week: WEEK[0], percent: -1.0, counts: -1.0 },
      { week: WEEK[1], percent: -1.5, counts: -1.5 },
      { week: WEEK[1], percent: -3.0, counts: -2.0 },
      { week: WEEK[1], percent: -2.2, counts: -2.0 },
      { week: WEEK[1], percent: -1.2, counts: -1.2 },
    ],
  },
  {
    name: 'skipped weeks give nothing to use later: one step from the last update, not one a week',
    updates: [
      { week: WEEK[0], percent: -1.0, counts: -1.0 },
      { week: WEEK[4], percent: -5.0, counts: -2.0 },
    ],
  },
  {
    name: 'a rise counts at once and in full, and the next week steps down from the rise',
    updates: [
      { week: WEEK[0], percent: -1.0, counts: -1.0 },
      { week: WEEK[1], percent: 2.5, counts: 2.5 },
      { week: WEEK[2], percent: -3.0, counts: 1.5 },
      { week: WEEK[2], percent: 3.1, counts: 3.1 },
      { week: WEEK[2], percent: -0.5, counts: 1.5 },
    ],
  },
  {
    name: 'never below -5.0 in a season',
    updates: [
      { week: WEEK[0], percent: -1.0, counts: -1.0 },
      { week: WEEK[1], percent: -2.0, counts: -2.0 },
      { week: WEEK[2], percent: -3.0, counts: -3.0 },
      { week: WEEK[3], percent: -4.0, counts: -4.0 },
      { week: WEEK[4], percent: -4.8, counts: -4.8 },
      { week: WEEK[5], percent: -9.0, counts: -5.0 },
    ],
  },
  {
    name: 'off and on again starts from 0: nothing is gained by it',
    updates: [
      { week: WEEK[0], percent: -1.0, counts: -1.0 },
      { week: WEEK[1], percent: 'off', counts: null },
      { week: WEEK[1], percent: -3.0, counts: -1.0 },
    ],
  },
  {
    name: 'a new season starts from 0',
    updates: [
      { week: WEEK[3], percent: -1.0, counts: -1.0 },
      { week: WEEK[4], percent: -2.0, counts: -2.0 },
      { week: WEEK[0], season: NEXT_SEASON, percent: -2.5, counts: -1.0 },
    ],
  },
  {
    name: 'decimals add without binary drift',
    updates: [
      { week: WEEK[0], percent: -0.1, counts: -0.1 },
      { week: WEEK[1], percent: -0.3, counts: -0.3 },
      { week: WEEK[2], percent: -1.4, counts: -1.3 },
      { week: WEEK[3], percent: -2.3, counts: -2.3 },
      { week: WEEK[4], percent: -3.7, counts: -3.3 },
    ],
  },
];

describe('the figure that counts', () => {
  it.each(CASES)('$name', ({ updates }) => {
    expect(countsAfter(updates)).toEqual(updates.map((update) => update.counts));
  });

  it('keeps the start of the week and the week, never the percent sent when the two differ', () => {
    const first = nextShare(null, { seasonId: SEASON, week: WEEK[0], tenths: -6 });
    const second = nextShare(first, { seasonId: SEASON, week: WEEK[1], tenths: -24 });
    expect(second).toEqual({ seasonId: SEASON, week: WEEK[1], counts: -16, base: -6 });
    expect(Object.values(second)).not.toContain(-24);
  });
});

describe('tenthsOf', () => {
  it.each([
    [-2.4, -24],
    [0, 0],
    [30, 300],
    [-30, -300],
    [0.1 + 0.2, 3],
    [-0.7, -7],
    [12.3, 123],
  ])('reads %s as %s tenths', (percent, tenths) => {
    expect(tenthsOf(percent)).toBe(tenths);
  });

  it.each([-2.45, 0.01, 30.1, -30.1, 31, Number.NaN, Number.POSITIVE_INFINITY])('refuses %s', (percent) => {
    expect(tenthsOf(percent)).toBeNull();
  });

  it('answers tenths as the percent the API sends', () => {
    expect([-16, 0, 3, -50].map(percentOf)).toEqual([-1.6, 0, 0.3, -5]);
  });
});
