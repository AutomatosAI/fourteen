// Chef's dinners as a shape: the nights, the leftovers, the one shopping list, the size, the words, and
// what is wrong said with its place and never the words sent; and which nights are left in a week.

import { describe, expect, it } from 'vitest';

import { RECIPE } from '../../book/__tests__/support/fixtures.js';
import { contentBytesOf } from '../../book/content.js';
import { dinnersFor } from '../../drafts/__tests__/support/ahead.js';
import { DINNERS_MAX_BYTES, dinnersContent, dinnersDraft, type Night } from '../content.js';
import { isThisWeekOrNext, mondaySchema, nightsFrom } from '../week.js';

const PLAN = dinnersFor('mon', 'tue', 'thu');

const problems = (value: unknown): string[] => {
  const parsed = dinnersDraft.safeParse(value);
  return parsed.success ? [] : parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
};
const withLeftovers = (...from: readonly (Night | null)[]) => ({
  ...PLAN,
  nights: PLAN.nights.map((night, at) => ({ ...night, leftoversFrom: from[at] ?? null })),
});

describe('the nights', () => {
  it('are read as the contract shows them, the recipe as the book reads one', () => {
    expect(dinnersContent.parse(PLAN)).toEqual(PLAN);
    expect(dinnersDraft.parse({ ...PLAN, mood: 'hungry', nights: PLAN.nights.map((night) => ({ ...night, why: 'x' })) })).toEqual(PLAN);
    expect(dinnersContent.safeParse({ ...PLAN, mood: 'hungry' }).success).toBe(false);
  });

  it('are in week order, each day at most once, 1 to 7 of them', () => {
    const order = 'nights: must be in week order, mon to sun, each day at most once';
    expect(problems(dinnersFor('tue', 'mon'))).toContain(order);
    expect(problems(dinnersFor('mon', 'mon'))).toContain(order);
    expect(problems(dinnersFor())).toHaveLength(1);
    expect(problems(dinnersFor('sun'))).toEqual([]);
    expect(problems({ ...PLAN, nights: [{ ...PLAN.nights[0], day: 'monday' }] })[0]).toMatch(/^nights\.0\.day: /u);
  });

  it('take leftovers from an earlier night there, a chain of them too, and from no other', () => {
    expect(problems(withLeftovers(null, 'mon', 'tue'))).toEqual([]);
    const wrong = 'must be null or the day of an earlier night here';
    expect(problems(withLeftovers('tue', null, null))).toEqual([`nights.0.leftoversFrom: ${wrong}`]);
    expect(problems(withLeftovers(null, 'tue', null))).toEqual([`nights.1.leftoversFrom: ${wrong}`]);
    expect(problems(withLeftovers(null, null, 'wed'))).toEqual([`nights.2.leftoversFrom: ${wrong}`]);
  });

  it('hold each recipe to the book’s own rules and size, so each can be saved to it', () => {
    const nights = [{ day: 'mon', recipe: { ...RECIPE, note: 'MARK only 300 kcal' }, leftoversFrom: null }];
    const said = problems({ ...PLAN, nights });
    expect(said).toEqual(['nights.0.recipe: must not mention calories, weight loss or any body measure']);
    expect(said.join()).not.toContain('MARK');
    expect(problems({ ...PLAN, nights: [{ ...nights[0], recipe: { ...RECIPE, serves: 13 } }] })[0]).toMatch(/^nights\.0\.recipe\.serves: /u);
  });
});

describe('the shopping list', () => {
  const list = (count: number, aisle = 'other') => ({ aisle, items: Array.from({ length: count }, (_, at) => ({ item: `thing ${at}`, amount: null })) });

  it('has each aisle at most once, 1 to 60 items in all', () => {
    expect(problems({ ...PLAN, shopping: [list(1), list(1)] })).toEqual(['shopping: must have each aisle at most once']);
    expect(problems({ ...PLAN, shopping: [list(40), list(20, 'frozen')] })).toEqual([]);
    expect(problems({ ...PLAN, shopping: [list(40), list(21, 'frozen')] })).toEqual(['shopping: must hold at most 60 items over all the aisles']);
    for (const shopping of [[], [list(0)]]) expect(problems({ ...PLAN, shopping })).toHaveLength(1);
  });

  it('names an unknown aisle’s choices whole, for the ask again', () => {
    const [said] = problems({ ...PLAN, shopping: [list(1, 'Vegetables')] });
    expect(said).toContain('herbs_and_spices, other');
    expect((said ?? '').length).toBeLessThanOrEqual(160);
  });

  it('names no calories either', () => {
    expect(problems({ ...PLAN, shopping: [{ aisle: 'other', items: [{ item: 'low calorie spray', amount: null }] }] })).toEqual([
      'shopping: must not mention calories, weight loss or any body measure',
    ]);
  });
});

describe('the size', () => {
  it(`is at most ${DINNERS_MAX_BYTES} bytes as stored, though each recipe fits the book`, () => {
    const week = dinnersFor('mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun');
    const stepped = (steps: number) => ({
      ...week,
      nights: week.nights.map((night) => ({ ...night, recipe: { ...RECIPE, steps: Array<string>(steps).fill('漢'.repeat(280)) } })),
    });
    expect(problems(stepped(7))).toEqual([]);
    expect(contentBytesOf(stepped(12))).toBeGreaterThan(DINNERS_MAX_BYTES);
    expect(problems(stepped(12))).toEqual([`: is too long to keep: at most ${DINNERS_MAX_BYTES} bytes`]);
  });
});

describe('the week and its nights', () => {
  it('is a real Monday', () => {
    expect(mondaySchema.safeParse('2027-01-04').success).toBe(true);
    for (const value of ['2027-01-05', '2027-02-30', '2027-1-4', '', 'next']) expect(mondaySchema.safeParse(value).success).toBe(false);
  });

  it('is this week or the next on the clock', () => {
    const on = (week: string) => isThisWeekOrNext(week, '2027-01-10');
    expect(['2026-12-28', '2027-01-04', '2027-01-11', '2027-01-18'].map(on)).toEqual([false, true, true, false]);
  });

  it('has the first nights still to come, tonight among them, and the ones left late in a week', () => {
    expect(nightsFrom('2027-01-11', '2027-01-10', 3)).toEqual(['mon', 'tue', 'wed']);
    expect(nightsFrom('2027-01-04', '2027-01-07', 3)).toEqual(['thu', 'fri', 'sat']);
    expect(nightsFrom('2027-01-04', '2027-01-09', 5)).toEqual(['sat', 'sun']);
    expect(nightsFrom('2027-01-04', '2027-01-10', 7)).toEqual(['sun']);
    expect(nightsFrom('2027-01-04', '2027-01-04', 7)).toHaveLength(7);
  });
});
