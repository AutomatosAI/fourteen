// Drinks not had and money kept (PRD-002 US-208): worked out from a usual week over the season's
// dry days; the answers read as typed, refused when out of range.

import { describe, expect, it } from 'vitest';

import { costText, DrinksSchema, keptOf, keptWords, typedCost, typedPerWeek } from '../drinks';
import { DRINKS_COPY, moneyWords } from '../strings';

describe('drinks not had, money kept', () => {
  it('works out about how many from a usual week, and what they cost', () => {
    const usual = { perWeek: 7, cost: 4.5, currency: '€' } as const;
    expect(keptOf(usual, 12)).toEqual({ drinks: 12, money: 54 });
    expect(keptOf({ ...usual, perWeek: 10 }, 3)).toEqual({ drinks: 4, money: 18 });
    expect(keptOf(usual, 0)).toEqual({ drinks: 0, money: 0 });
    const kept = keptOf(usual, 12);
    expect(DRINKS_COPY.notHad(kept.drinks)).toBe('About 12 drinks not had.');
    expect(DRINKS_COPY.kept(moneyWords(usual.currency, kept.money))).toBe('About €54 kept.');
    expect(DRINKS_COPY.notHad(1)).toBe('About 1 drink not had.');
  });

  it('says something plain and kind under one drink, never "About 0 drinks" (review)', () => {
    const usual = { perWeek: 2, cost: 5, currency: '£' } as const;
    expect(keptWords(usual, 0)).toEqual({ drinks: DRINKS_COPY.noneYet, money: null });
    expect(keptWords(usual, 1)).toEqual({ drinks: DRINKS_COPY.noneYet, money: null });
    expect(keptWords(usual, 7)).toEqual({
      drinks: 'About 2 drinks not had.',
      money: 'About £10 kept.',
    });
    expect(DRINKS_COPY.noneYet).not.toMatch(/\b0\b/);
  });

  it('reads the answers as typed', () => {
    expect(typedPerWeek('12')).toBe(12);
    expect(typedPerWeek('0')).toBeNull();
    expect(typedPerWeek('101')).toBeNull();
    expect(typedPerWeek('1.5')).toBeNull();
    expect(typedCost('4,50')).toBe(4.5);
    expect(typedCost('5')).toBe(5);
    expect(typedCost('0')).toBeNull();
    expect(typedCost('5.555')).toBeNull();
    expect(costText(4.5)).toBe('4.50');
    expect(costText(5)).toBe('5');
  });

  it('is off until answered, and reads a broken entry as off', () => {
    expect(DrinksSchema.parse(null)).toBeNull();
    expect(DrinksSchema.safeParse({ perWeek: 0, cost: 1, currency: '€' }).success).toBe(false);
    expect(DrinksSchema.safeParse({ perWeek: 3, cost: 1, currency: '¥' }).success).toBe(false);
  });
});
