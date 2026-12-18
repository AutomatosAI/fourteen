// The one schema a workout or a recipe is held by, for a person's book and a coach's draft: the
// limits, the order of a workout's parts, exactly one of reps and seconds, the one-line rule, and
// R9 (no calories, no body measure, no weight to lift).

import { describe, expect, it } from 'vitest';

import { bookContent, CONTENT_MAX_BYTES, contentHashOf, draftContent, isTooLong } from '../content.js';
import { RECIPE, WORKOUT } from './support/fixtures.js';

const withMove = (move: object) => ({ ...WORKOUT, parts: [{ part: 'main', rounds: 1, moves: [move] }] });
const MOVE = { name: 'Squats', reps: 10, seconds: null, rest: 30, note: null };

describe('a workout', () => {
  it('takes the contract’s shape', () => {
    expect(bookContent.parse(WORKOUT)).toEqual(WORKOUT);
  });

  it('needs main, and the parts in order, each at most once', () => {
    expect(bookContent.safeParse({ ...WORKOUT, parts: [WORKOUT.parts[0]] }).success).toBe(false);
    expect(bookContent.safeParse({ ...WORKOUT, parts: [WORKOUT.parts[1], WORKOUT.parts[0]] }).success).toBe(false);
    expect(bookContent.safeParse({ ...WORKOUT, parts: [WORKOUT.parts[1], WORKOUT.parts[1]] }).success).toBe(false);
  });

  it('needs exactly one of reps and seconds', () => {
    expect(bookContent.safeParse(withMove({ ...MOVE, seconds: 30 })).success).toBe(false);
    expect(bookContent.safeParse(withMove({ ...MOVE, reps: null })).success).toBe(false);
    expect(bookContent.safeParse(withMove({ ...MOVE, reps: null, seconds: 30 })).success).toBe(true);
  });

  it('holds the limits', () => {
    expect(bookContent.safeParse({ ...WORKOUT, minutes: 4 }).success).toBe(false);
    expect(bookContent.safeParse({ ...WORKOUT, minutes: 121 }).success).toBe(false);
    expect(bookContent.safeParse({ ...WORKOUT, title: 'x'.repeat(61) }).success).toBe(false);
    expect(bookContent.safeParse({ ...WORKOUT, kit: Array.from({ length: 7 }, () => 'mat') }).success).toBe(false);
    expect(bookContent.safeParse(withMove({ ...MOVE, reps: 101 })).success).toBe(false);
    expect(bookContent.safeParse(withMove({ ...MOVE, rest: 301 })).success).toBe(false);
    expect(bookContent.safeParse(withMove({ ...MOVE, note: 'x'.repeat(141) })).success).toBe(false);
  });
});

describe('a recipe', () => {
  it('takes the contract’s shape', () => {
    expect(bookContent.parse(RECIPE)).toEqual(RECIPE);
  });

  it('holds the limits', () => {
    expect(bookContent.safeParse({ ...RECIPE, serves: 13 }).success).toBe(false);
    expect(bookContent.safeParse({ ...RECIPE, minutes: 241 }).success).toBe(false);
    expect(bookContent.safeParse({ ...RECIPE, steps: [] }).success).toBe(false);
    expect(bookContent.safeParse({ ...RECIPE, steps: ['x'.repeat(281)] }).success).toBe(false);
    expect(bookContent.safeParse({ ...RECIPE, ingredients: Array.from({ length: 26 }, () => ({ item: 'egg', amount: null })) }).success).toBe(false);
  });
});

describe('a recipe’s foods (PRD-005 US-505)', () => {
  const withFood = (food: unknown) => ({ ...RECIPE, ingredients: [{ item: 'chicken thighs', amount: '8', food }] });
  const FOOD = { id: 12345, grams: 800 };

  it('keeps a food’s number and grams on an ingredient', () => {
    expect(bookContent.parse(withFood(FOOD))).toMatchObject({ ingredients: [{ item: 'chicken thighs', amount: '8', food: FOOD }] });
    expect(draftContent.parse(withFood(FOOD))).toMatchObject({ ingredients: [{ food: FOOD }] });
  });

  it('keeps a recipe with none, from an older phone or kept before, exactly as it was, hash included', () => {
    expect(bookContent.parse(RECIPE)).toEqual(RECIPE);
    const withNull = bookContent.parse({ ...RECIPE, ingredients: RECIPE.ingredients.map((one) => ({ ...one, food: null })) });
    expect(withNull).toEqual(RECIPE);
    expect(contentHashOf(withNull)).toBe(contentHashOf(bookContent.parse(RECIPE)));
    expect(withNull.kind === 'recipe' && withNull.ingredients.every((one) => !('food' in one))).toBe(true);
  });

  it('refuses, in a person’s body, a food that does not fit', () => {
    const bad = [{ id: 0, grams: 10 }, { id: 2_147_483_648, grams: 10 }, { id: 1, grams: 0 }, { id: 1, grams: 5001 }, { id: 1, grams: 2.5 }];
    for (const food of [...bad, { id: 1 }, { id: '1', grams: 10 }, { ...FOOD, name: 'chicken' }, 7]) {
      expect(bookContent.safeParse(withFood(food)).success).toBe(false);
    }
    expect(bookContent.safeParse(withFood({ id: 1, grams: 5000 })).success).toBe(true);
  });

  it('drops, in a coach’s draft, a food that does not fit, and keeps the rest of the recipe', () => {
    for (const food of [{ id: 0, grams: 10 }, { id: 1, grams: 2.5 }, 'chicken', { id: 1 }]) {
      const read = draftContent.parse(withFood(food));
      expect(read.kind === 'recipe' && read.ingredients[0]).toEqual({ item: 'chicken thighs', amount: '8' });
    }
    expect(draftContent.parse(withFood({ ...FOOD, name: 'chicken' }))).toMatchObject({ ingredients: [{ food: FOOD }] });
  });
});

describe('every text', () => {
  it('is put on one line: breaks and runs of space become one space, a blank note is null', () => {
    const parsed = bookContent.parse({ ...RECIPE, title: '  Tray\nbake now  ', note: '   ' });
    expect(parsed).toMatchObject({ title: 'Tray bake now', note: null });
  });

  it('refuses a bidirectional override and a blank title', () => {
    expect(bookContent.safeParse({ ...RECIPE, title: '‮' }).success).toBe(false);
    expect(bookContent.safeParse({ ...RECIPE, title: '   ' }).success).toBe(false);
  });
});

describe('R9', () => {
  it('refuses calories, weight loss and body measures, anywhere in it', () => {
    expect(bookContent.safeParse({ ...RECIPE, note: 'About 400 calories a portion.' }).success).toBe(false);
    expect(bookContent.safeParse({ ...RECIPE, steps: ['Great for weight loss.'] }).success).toBe(false);
    expect(bookContent.safeParse(withMove({ ...MOVE, note: 'Burns 200 kcal.' })).success).toBe(false);
    expect(bookContent.safeParse({ ...WORKOUT, title: 'BMI blaster' }).success).toBe(false);
  });

  it('refuses a weight to lift in a workout, not an amount in a recipe', () => {
    expect(bookContent.safeParse(withMove({ ...MOVE, name: 'Goblet squat 12 kg' })).success).toBe(false);
    expect(bookContent.safeParse(withMove({ ...MOVE, note: 'Use 20lbs.' })).success).toBe(false);
    expect(bookContent.safeParse({ ...RECIPE, ingredients: [{ item: 'chicken thighs', amount: '1 kg' }] }).success).toBe(true);
  });

  it('finds the words behind invisible characters and in full-width letters, and "kcals"', () => {
    expect(bookContent.safeParse({ ...RECIPE, note: 'About 400 cal\u200Bories a portion.' }).success).toBe(false);
    expect(bookContent.safeParse({ ...RECIPE, note: 'About 400 calo\u00ADries.' }).success).toBe(false);
    expect(bookContent.safeParse({ ...RECIPE, note: 'Only 300 \uFF4B\uFF43\uFF41\uFF4C.' }).success).toBe(false);
    expect(bookContent.safeParse({ ...RECIPE, note: 'Around 300 kcals.' }).success).toBe(false);
    expect(bookContent.safeParse({ ...RECIPE, steps: ['Good for weight\u2060 loss.'] }).success).toBe(false);
    expect(bookContent.safeParse(withMove({ ...MOVE, name: 'Goblet squat 12 \uFF4B\uFF47' })).success).toBe(false);
    // Fillers that are not format characters, and one standing where a space would.
    expect(bookContent.safeParse({ ...RECIPE, note: 'About 400 cal\u034Fories.' }).success).toBe(false);
    expect(bookContent.safeParse({ ...RECIPE, note: 'About 400 cal\u3164ories.' }).success).toBe(false);
    expect(bookContent.safeParse({ ...RECIPE, note: 'Low\u200Bcalories\u200Bhere.' }).success).toBe(false);
    expect(bookContent.safeParse({ ...RECIPE, note: 'Serve with a zero\u200Bwidth smile.' }).success).toBe(true);
    expect(bookContent.safeParse({ ...RECIPE, note: 'Good for the heart \u2764\uFE0F' }).success).toBe(true);
  });
});

describe('the size', () => {
  const WIDE = '\u6F22';
  const big = (steps: number): object => ({
    ...RECIPE,
    ingredients: Array.from({ length: 25 }, () => ({ item: WIDE.repeat(60), amount: WIDE.repeat(30) })),
    steps: Array.from({ length: steps }, () => WIDE.repeat(280)),
  });

  it(`refuses one over ${CONTENT_MAX_BYTES} bytes as the database prints it, within every field's limit`, () => {
    const over = bookContent.safeParse(big(12));
    expect(over.success).toBe(false);
    expect(!over.success && isTooLong(over.error)).toBe(true);
    expect(bookContent.safeParse(big(4)).success).toBe(true);
    const otherwise = bookContent.safeParse({ ...RECIPE, minutes: 1 });
    expect(otherwise.success).toBe(false);
    expect(otherwise.error !== undefined && isTooLong(otherwise.error)).toBe(false);
  });
});

describe('the hash', () => {
  it('is the same for a draft and the same content kept, whatever the key order or spacing', () => {
    const draft = draftContent.parse({ ...RECIPE, chef: 'yes' });
    const reordered = Object.fromEntries(Object.entries({ ...RECIPE, title: `  ${RECIPE.title}  ` }).reverse());
    const kept = bookContent.parse(reordered);
    expect(contentHashOf(kept)).toBe(contentHashOf(draft));
    expect(contentHashOf(bookContent.parse({ ...RECIPE, title: 'Another' }))).not.toBe(contentHashOf(draft));
  });
});

describe('strict and loose', () => {
  it('the book refuses a field the contract does not name; a draft drops it', () => {
    expect(bookContent.safeParse({ ...RECIPE, calories: 400 }).success).toBe(false);
    expect(draftContent.parse({ ...RECIPE, chef: 'yes' })).toEqual(RECIPE);
  });
});
