// The one schema a workout or a recipe is held by, for a person's book and a coach's draft: the
// limits, the order of a workout's parts, exactly one of reps and seconds, the one-line rule, and
// R9 (no calories, no body measure, no weight to lift).

import { describe, expect, it } from 'vitest';

import { bookContent, draftContent } from '../content.js';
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
});

describe('strict and loose', () => {
  it('the book refuses a field the contract does not name; a draft drops it', () => {
    expect(bookContent.safeParse({ ...RECIPE, calories: 400 }).success).toBe(false);
    expect(draftContent.parse({ ...RECIPE, chef: 'yes' })).toEqual(RECIPE);
  });
});
