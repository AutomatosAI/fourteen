// Me's progress (progress.ts): the person's own week scores from the server's history, this week
// marked, a week with no score as no bar; the bests as the server sends them, the dry streak only
// for a person doing dry days and the crowns held alone or shared; nothing from an older server.

import { describe, expect, it } from 'vitest';

import { boards } from '../../boards/__tests__/fixtures';
import { bestsOf, weekPicked, yourWeeksOf } from '../progress';

const point = (week: number, score: number) => ({
  week,
  score,
  outOf: 14,
  total: score,
  points: { dryDays: 7, checkIns: Math.max(score - 7, 0), target: 0 },
  sessions: 3,
  sessionsTarget: 3,
  dryDays: 7,
  doingDry: true,
});

const HISTORY = {
  weeks: [1, 2, 3].map((number) => ({
    number,
    startsOn: `2027-01-0${number}`,
    endsOn: `2027-01-0${number}`,
    final: number < 3,
  })),
  people: [{ memberId: 'm-1', you: true, weeks: [point(2, 12), point(3, 9)] }],
  bests: { weekScore: 12, sessionsInAWeek: 4, dryStreak: 11 },
};

describe('Your weeks', () => {
  it('draws your week scores, a week before you joined as none, this week marked', () => {
    const chart = yourWeeksOf(boards({ history: HISTORY }));
    expect(chart).toMatchObject({ values: [null, 12, 9], weeks: [1, 2, 3], marked: 2 });
    expect(chart?.summary).toBe(
      'Your week scores out of 14: week 1, no score; week 2, 12; week 3, 9.',
    );
    if (chart === null) throw new Error('no chart');
    expect(weekPicked(chart, 2)).toBe('Week 3 (this week, so far): 9 of 14');
    expect(weekPicked(chart, 0)).toBe('Week 1: no score');
  });

  it('draws nothing from an older server or before the first week', () => {
    expect(yourWeeksOf(boards())).toBeNull();
    expect(yourWeeksOf(undefined)).toBeNull();
    expect(yourWeeksOf(boards({ history: { ...HISTORY, weeks: [] } }))).toBeNull();
  });
});

describe('Your bests', () => {
  it('are the server’s, with every crown held, alone or shared', () => {
    expect(
      bestsOf(boards({ history: HISTORY }), true).map((best) => [best.label, best.value]),
    ).toEqual([
      ['Best week score', '12'],
      ['Longest dry streak', '11 days'],
      ['Most sessions in a week', '4'],
      ['Crowns won', '1'],
    ]);
  });

  it('leave out the dry streak for a person not doing dry days, and say a missing best plainly', () => {
    const none = { ...HISTORY, bests: { weekScore: null, sessionsInAWeek: null, dryStreak: 0 } };
    expect(bestsOf(boards({ history: none }), false).map((best) => best.value)).toEqual([
      '–',
      '–',
      '1',
    ]);
    expect(bestsOf(boards(), true)).toEqual([]);
  });

  it('carry the same figure for the dot numerals, with the streak’s unit beside it', () => {
    const bests = bestsOf(boards({ history: HISTORY }), true);
    expect(bests.map((best) => [best.figure, best.unit])).toEqual([
      [12, undefined],
      [11, 'days'],
      [4, undefined],
      [1, undefined],
    ]);
    const none = { ...HISTORY, bests: { weekScore: null, sessionsInAWeek: null, dryStreak: 0 } };
    expect(bestsOf(boards({ history: none }), false)[0]?.figure).toBeNull();
  });
});
