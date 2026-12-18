// The figure a person adds, what stands in the way of it, and the words about it: the same money Me
// shows, in whole units; the money signs; whose figure the total would be; and every note while on.

import { describe, expect, it } from 'vitest';

import { keptOf } from '../../drinks/drinks';
import { blockerOf, figureOf, goalWith, lit, reached } from '../figure';
import { FIGURE_MOST } from '../schemas';
import { aloneLine, moneySeen, previewLine, shareNote, showsGoalShare } from '../share-view';
import { GOAL_COPY, GOAL_SHARE_COPY } from '../strings';
import { GOAL, USUAL } from './fixtures';

const DRY = { doing: true, seasonDays: 14 };

describe('the figure', () => {
  it('is the money Me shows, in whole units and the usual week’s sign', () => {
    const figure = figureOf(USUAL, DRY);
    expect(figure).toEqual({ amount: keptOf(USUAL, 14).money, currency: '€' });
    expect(Number.isInteger(figure?.amount)).toBe(true);
  });

  it('is none with no usual week, or for a person not doing dry days', () => {
    expect(figureOf(null, DRY)).toBeNull();
    expect(figureOf(USUAL, { ...DRY, doing: false })).toBeNull();
  });

  it('never goes past what the server takes, or under nothing', () => {
    const dear = { perWeek: 100, cost: 1000, currency: '€' } as const;
    expect(figureOf(dear, { doing: true, seasonDays: 31 })?.amount).toBe(FIGURE_MOST);
    expect(figureOf(USUAL, { doing: true, seasonDays: 0 })?.amount).toBe(0);
  });

  it('says what is in the way: dry days first, then the usual week, then the money sign', () => {
    expect(blockerOf(null, { ...DRY, doing: false }, GOAL)).toBe('notDry');
    expect(blockerOf(null, DRY, GOAL)).toBe('noUsualWeek');
    expect(blockerOf({ ...USUAL, currency: '£' }, DRY, GOAL)).toBe('currency');
    expect(blockerOf(USUAL, DRY, GOAL)).toBeNull();
  });
});

describe('the bar', () => {
  it('lights up to the target and no further, and says when it is reached', () => {
    expect(lit(GOAL)).toBe(230);
    expect(lit({ ...GOAL, total: 900 })).toBe(500);
    expect(lit({ ...GOAL, target: null })).toBe(0);
    expect(reached(GOAL)).toBe(false);
    expect(reached({ ...GOAL, total: 500 })).toBe(true);
    expect(reached({ ...GOAL, target: null })).toBe(false);
  });

  it('is always said to be tracking only', () => {
    expect(GOAL_COPY.tracking).toMatch(/Tracking only/);
    expect(GOAL_COPY.adding(1)).toBe('1 person is adding to it.');
    expect(GOAL_COPY.adding(4)).toBe('4 people are adding to it.');
  });
});

describe('the sheet before it is turned on', () => {
  const mine = { amount: 54, currency: '€' } as const;

  it('shows the total as it would be, and between how many', () => {
    expect(goalWith(GOAL, mine)).toEqual({ total: 284, adding: 5 });
    expect(previewLine(GOAL, mine)).toBe('Porto trip, €284 kept between 5 of you');
  });

  it('says the total would be their figure while nobody else adds', () => {
    const first = { ...GOAL, total: 0, adding: 0 };
    expect(aloneLine(first)).toBe(GOAL_SHARE_COPY.alone);
    expect(previewLine(first, mine)).toBe('Porto trip, €54 kept by 1 of you');
    expect(aloneLine(GOAL)).toBe(GOAL_SHARE_COPY.moves);
  });
});

describe('the switch', () => {
  it('shows with a goal, or while a figure is in one, and never from an older server', () => {
    expect(showsGoalShare({ goal: false }, GOAL)).toBe(true);
    expect(showsGoalShare({ goal: true }, null)).toBe(true);
    expect(showsGoalShare({ goal: false }, null)).toBe(false);
    expect(showsGoalShare({}, GOAL)).toBe(false);
    expect(showsGoalShare({ goal: true }, undefined)).toBe(false);
  });

  it('says what a person adding should know, and nothing while it is off', () => {
    const on = { sharing: { goal: true }, goal: GOAL, usual: USUAL, dry: DRY };
    expect(shareNote(on)).toBeNull();
    expect(shareNote({ ...on, sharing: { goal: false } })).toBeNull();
    expect(shareNote({ ...on, goal: { ...GOAL, adding: 1 } })).toBe(GOAL_SHARE_COPY.onAlone);
    expect(shareNote({ ...on, sharing: { goal: true, steppedBack: true } })).toBe(
      GOAL_SHARE_COPY.steppedBack,
    );
    expect(shareNote({ ...on, usual: null })).toBe(GOAL_SHARE_COPY.staleUsualWeek);
    expect(shareNote({ ...on, dry: { ...DRY, doing: false } })).toBe(GOAL_SHARE_COPY.staleNotDry);
    expect(shareNote({ ...on, usual: { ...USUAL, currency: '£' } })).toBe(
      GOAL_SHARE_COPY.staleCurrency('£', '€'),
    );
  });
});

describe('who sees the money kept, on Me', () => {
  it('is only theirs until it is in a goal, in any of their groups', () => {
    expect(moneySeen(true, [{ goal: false }, { goal: false }])).toBe('you');
    expect(moneySeen(true, [{ goal: false }, { goal: true }])).toBe('total');
    expect(moneySeen(false, [undefined])).toBe('you');
  });

  it('is never said to be only theirs while a group’s switches are not read', () => {
    expect(moneySeen(true, [{ goal: false }, undefined])).toBeNull();
    expect(moneySeen(true, [{ goal: true }, undefined])).toBe('total');
  });
});
