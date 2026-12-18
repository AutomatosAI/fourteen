// What comes with the app (PRD-002 US-204, US-205): eight workouts and six recipes, each held to
// the contract's schema, passed by the safety gate whole and line by line, with no calorie, weight
// or body talk (R9), and the recipes the PRD asks for: a vegetarian one, a one-tray one and an
// alcohol-free drink.

import { describe, expect, it } from 'vitest';

import { checkBeforeShow } from '../../safety/gate';
import { CHECK_IN_TYPES } from '../../today/schemas';
import { ContentSchema, FoodSchema, RecipeSchema, textsOf, WorkoutSchema } from '../content';
import { contentPasses } from '../screen-content';
import { startersOf, starterById, STARTER_PREFIX } from '../starters';
import { STARTER_RECIPES } from '../starters/recipes';
import { STARTER_WORKOUTS } from '../starters/workouts';

const ALL = [...STARTER_WORKOUTS, ...STARTER_RECIPES];
/** Words the app's food and training never use (R9: no calories, no weight-loss or body talk). */
const NEVER =
  /calori|kcal|\bweight\b|lose|slim|\bfat\b|burn|diet|skinny|toned|bikini|beach body|belly|guilt|cheat|detox|clean eating|bmi/i;
const MEAT = /chicken|salmon|turkey|beef|pork|lamb|bacon|ham\b|fish|prawn|tuna|mince/i;
const ALCOHOL =
  /\bbeer\b|\bwine\b|\bgin\b|vodka|whisk|\brum\b|cider|lager|prosecco|(?<!no )alcohol(?!-free)/i;

describe('the workouts that come with the app', () => {
  it('are the eight the PRD names, each held to the workout schema', () => {
    expect(STARTER_WORKOUTS.map((each) => each.id)).toEqual([
      'app-bodyweight-20',
      'app-bodyweight-10',
      'app-dumbbells-30',
      'app-legs-and-core',
      'app-walk-run',
      'app-mobility-15',
      'app-band-20',
      'app-gym-basics',
    ]);
    for (const each of STARTER_WORKOUTS) {
      expect(WorkoutSchema.safeParse(each.content).success, each.id).toBe(true);
      expect(CHECK_IN_TYPES).toContain(each.type);
    }
  });
});

describe('the recipes that come with the app', () => {
  it('are six, each held to the recipe schema', () => {
    expect(STARTER_RECIPES).toHaveLength(6);
    for (const each of STARTER_RECIPES) {
      expect(RecipeSchema.safeParse(each.content).success, each.id).toBe(true);
    }
  });

  it('hold a vegetarian one, a one-tray one and an alcohol-free drink', () => {
    const texts = STARTER_RECIPES.map((each) => textsOf(each.content).join(' '));
    expect(texts.some((text) => !MEAT.test(text))).toBe(true);
    expect(texts.some((text) => /tray/i.test(text))).toBe(true);
    expect(STARTER_RECIPES.map((each) => each.id)).toContain('app-ginger-fizz');
    const fizz = textsOf(starterById('app-ginger-fizz')!.content).join(' ');
    expect(fizz).not.toMatch(ALCOHOL);
  });
});

describe('everything that comes with the app', () => {
  it('has a unique id under the app’s prefix, found again by it', () => {
    const ids = ALL.map((each) => each.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(id.startsWith(STARTER_PREFIX)).toBe(true);
      expect(starterById(id)?.id).toBe(id);
    }
    expect(starterById('not-a-starter')).toBeNull();
    expect(startersOf('workout')).toBe(STARTER_WORKOUTS);
    expect(startersOf('recipe')).toBe(STARTER_RECIPES);
  });

  it('passes the safety gate whole and line by line', () => {
    for (const each of ALL) {
      expect(ContentSchema.safeParse(each.content).success).toBe(true);
      expect(contentPasses(each.content), each.id).toBe(true);
      for (const text of textsOf(each.content)) expect(checkBeforeShow(text).ok, text).toBe(true);
    }
  });

  it('gives every ingredient with an amount its food, so each shows its figure (PRD-005)', () => {
    for (const each of STARTER_RECIPES) {
      for (const one of each.content.ingredients) {
        const label = `${each.id}: ${one.item}`;
        if (one.amount === null) expect(one.food, label).toBeUndefined();
        else expect(FoodSchema.safeParse(one.food).success, label).toBe(true);
      }
    }
  });

  it('never talks of calories, weight loss or bodies', () => {
    for (const each of ALL) {
      for (const text of textsOf(each.content)) expect(text).not.toMatch(NEVER);
    }
  });
});
