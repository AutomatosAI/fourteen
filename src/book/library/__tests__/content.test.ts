// Every recipe and workout the server puts in the library (PRD-007), held to the phone's own rules
// before it is deployed: the contract's schema, the safety gate whole and line by line, a food for
// every ingredient with an amount so each recipe can show its figure, no alcohol, and no calories,
// weight or body talk in the words (R9). The data is the server's migrations (seeded.ts); an item
// that fails here is asked of its coach again, never changed by hand.

import { describe, expect, it } from 'vitest';

import { figureAskOf } from '../../../recipe-figures/figures';
import { checkBeforeShow } from '../../../safety/gate';
import { ContentSchema, textsOf, type Content, type Recipe, type Workout } from '../../content';
import { contentPasses } from '../../screen-content';
import { isLibraryId } from '../id';
import { BookLibrarySchema, LibraryItemAnswerSchema } from '../schemas';
import { SEEDED_CONTENTS, SEEDED_ROWS, type SeededRow } from './seeded';

/** Words the app's food and training never use (R9). */
const NEVER =
  /calori|kcal|\blose\b|\bslim|\bfat\b|\bburn|\bdiet|skinny|toned|bikini|beach body|belly|guilt|cheat|detox|clean eating|\bbmi\b|your weight|weight loss/i;
/** A weight to lift: a workout never says how many kilos (R9). */
const KILOS = /\d\s?(?:kg|kilos?|lbs?|pounds?|stone)\b/i;
const ALCOHOL =
  /\bbeer\b|\bwine\b(?! vinegar)|\bgin\b|vodka|whisk(?:e?y)\b|\brum\b|cider(?! vinegar)|lager|prosecco|\bale\b|brandy|sherry/i;

const CONTENTS: readonly Content[] = SEEDED_CONTENTS.map((content) => ContentSchema.parse(content));
const recipes = CONTENTS.filter((content): content is Recipe => content.kind === 'recipe');
const workouts = CONTENTS.filter((content): content is Workout => content.kind === 'workout');

describe('every item the server puts in the library', () => {
  it('is read from the migrations: the first seventy-four, each a row under an id of its own', () => {
    expect(SEEDED_ROWS.length).toBeGreaterThanOrEqual(74);
    expect(SEEDED_CONTENTS).toHaveLength(SEEDED_ROWS.length);
    expect(new Set(SEEDED_ROWS.map((row) => row.id)).size).toBe(SEEDED_ROWS.length);
  });

  it('is content the book reads whole, with nothing dropped', () => {
    for (const content of SEEDED_CONTENTS) expect(ContentSchema.parse(content)).toEqual(content);
  });

  it('passes the safety gate whole and line by line', () => {
    for (const content of CONTENTS) {
      expect(contentPasses(content), content.title).toBe(true);
      for (const text of textsOf(content)) expect(checkBeforeShow(text).ok, text).toBe(true);
    }
  });

  it('never talks of calories, weight loss or bodies, and names no kilos to lift', () => {
    for (const content of CONTENTS) {
      for (const text of textsOf(content)) expect(text).not.toMatch(NEVER);
    }
    for (const workout of workouts) {
      for (const text of textsOf(workout)) expect(text).not.toMatch(KILOS);
    }
  });
});

describe('every recipe in it', () => {
  it('has a figure to ask for: a food for every ingredient with an amount', () => {
    for (const recipe of recipes) {
      const amounts = recipe.ingredients.filter((one) => one.amount !== null);
      expect(figureAskOf(recipe)?.foods.length, recipe.title).toBe(amounts.length);
    }
  });

  it('has no alcohol in it', () => {
    for (const recipe of recipes) {
      for (const text of textsOf(recipe)) expect(text).not.toMatch(ALCOHOL);
    }
  });
});

describe('the server’s answers about them', () => {
  const recipeRow = ({ id, by, course, content }: SeededRow) => {
    const { title, minutes, serves } = content as Recipe;
    return { id, title, by, minutes, serves, course, figure: null, picture: null };
  };
  const workoutRow = ({ id, by, kit, focus, checkIn, content }: SeededRow) => {
    const { title, minutes } = content as Workout;
    return { id, title, by, minutes, kit, focus, checkIn, picture: null };
  };

  it('are read with no row left out', () => {
    const answer = {
      recipes: SEEDED_ROWS.filter((row) => row.kind === 'recipe').map(recipeRow),
      workouts: SEEDED_ROWS.filter((row) => row.kind === 'workout').map(workoutRow),
    };
    expect(BookLibrarySchema.parse(answer)).toEqual(answer);
  });

  it('are read an item each, under an id of the library', () => {
    for (const { id, by, content, checkIn } of SEEDED_ROWS) {
      expect(isLibraryId(id), id).toBe(true);
      const item = { id, by, content, checkIn, picture: null };
      expect(LibraryItemAnswerSchema.parse({ item }), id).toEqual(item);
    }
  });
});
