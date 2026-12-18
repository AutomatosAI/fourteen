// What fits as a week of dinners (PRD-004 US-404): the contract's shape, whole or not at all, and
// every word of it past the safety gate before any is shown or kept.

import { describe, expect, it } from 'vitest';

import { DinnersSchema, dinnersTexts, screenedDinners, type Dinners } from '../content';
import { dinnersReadOf, KeptDinnersSchema } from '../schemas';
import { DINNERS } from './fixtures';

const fits = (change: Partial<Record<keyof Dinners, unknown>>) =>
  DinnersSchema.safeParse({ ...DINNERS, ...change }).success;
const [mon, tue, thu] = DINNERS.nights as [
  Dinners['nights'][number],
  Dinners['nights'][number],
  Dinners['nights'][number],
];

/** The dinners with one word of them something the gate holds back. */
const withTitle = (title: string): Dinners => ({
  ...DINNERS,
  nights: [{ ...mon, recipe: { ...mon.recipe, title } }, tue, thu],
});

describe('a week of dinners', () => {
  it('fits as the contract has it, dropping a field it does not name', () => {
    expect(DinnersSchema.parse({ ...DINNERS, extra: 1 })).toEqual(DINNERS);
  });

  it('does not fit with a night twice, out of order, none, or a day of no week', () => {
    expect(fits({ nights: [mon, mon] })).toBe(false);
    expect(fits({ nights: [{ ...tue, leftoversFrom: null }, mon] })).toBe(false);
    expect(fits({ nights: [] })).toBe(false);
    expect(fits({ nights: [{ ...mon, day: 'monday' }] })).toBe(false);
  });

  it('does not fit with leftovers from a later night, its own, or one not planned', () => {
    expect(fits({ nights: [{ ...mon, leftoversFrom: 'tue' }, tue] })).toBe(false);
    expect(fits({ nights: [{ ...mon, leftoversFrom: 'mon' }] })).toBe(false);
    expect(fits({ nights: [mon, { ...thu, leftoversFrom: 'wed' }] })).toBe(false);
    expect(fits({ nights: [mon, tue, { ...thu, leftoversFrom: 'tue' }] })).toBe(true);
  });

  it('does not fit with an aisle twice, an unknown one, or over 60 items in all', () => {
    const many = (count: number) =>
      Array.from({ length: count }, (_, index) => ({ item: `item ${index}`, amount: null }));
    const veg = { aisle: 'veg_and_fruit', items: many(1) };
    expect(fits({ shopping: [veg, veg] })).toBe(false);
    expect(fits({ shopping: [{ ...veg, aisle: 'sweets' }] })).toBe(false);
    expect(fits({ shopping: [] })).toBe(false);
    expect(fits({ shopping: [veg, { aisle: 'bakery', items: many(60) }] })).toBe(false);
    expect(fits({ shopping: [veg, { aisle: 'bakery', items: many(59) }] })).toBe(true);
  });
});

describe('the safety gate over the whole plan', () => {
  it('reads every text: the recipes and the list as it is drawn', () => {
    const texts = dinnersTexts(DINNERS);
    expect(texts).toContain('Chicken and chickpea tray bake');
    expect(texts).toContain('Roast for 40 minutes.');
    expect(texts).toContain('2 red onions');
    expect(texts).toContain('lemons');
  });

  it('holds back the whole of it for one line, in a recipe or on the list', () => {
    expect(screenedDinners(DINNERS)).toBe(DINNERS);
    expect(screenedDinners(withTitle('Have a beer tonight.'))).toBeNull();
    const list = [{ aisle: 'other' as const, items: [{ item: 'have a beer', amount: null }] }];
    expect(screenedDinners({ ...DINNERS, shopping: list })).toBeNull();
  });

  it('keeps no word of a draft, or of kept dinners, that are held back', () => {
    const held = withTitle('Have a beer tonight.');
    expect(dinnersReadOf({ draft: held, replyId: 'r-1' })).toEqual({ kind: 'held' });
    expect(KeptDinnersSchema.parse({ content: held, by: 'chef' })).toEqual({ kind: 'held' });
  });
});

describe('the answers', () => {
  it('reads a draft with the id of Chef’s answer, or none', () => {
    const draft = { kind: 'draft', content: DINNERS };
    expect(dinnersReadOf({ draft: DINNERS, replyId: 'r-1' })).toEqual({ ...draft, replyId: 'r-1' });
    expect(dinnersReadOf({ draft: DINNERS })).toEqual({ ...draft, replyId: null });
  });

  it('never half-reads one', () => {
    expect(dinnersReadOf({ draft: { ...DINNERS, shopping: [] } })).toEqual({ kind: 'unreadable' });
    expect(dinnersReadOf(undefined)).toEqual({ kind: 'unreadable' });
  });

  it('reads kept dinners, with Chef named only when the server says so', () => {
    expect(KeptDinnersSchema.parse({ content: DINNERS, by: null })).toMatchObject({ by: null });
    expect(KeptDinnersSchema.parse({ content: DINNERS, by: 'bob' })).toMatchObject({ by: null });
  });
});
