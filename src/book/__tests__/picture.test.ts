// The pictures on recipes and workouts against the contract (docs/api.md, "A recipe's picture", "A
// workout's picture"): the examples the server's own test reads (server/contract/pictures.json), and a
// server before them.

import { describe, expect, it } from 'vitest';

import examples from '../../../server/contract/pictures.json';
import { BookLibrarySchema } from '../library/schemas';
import { ItemPictureField, RecipePictureSchema, WorkoutPictureSchema } from '../picture';
import { bookItemOf } from '../schemas';

const [recipe] = examples.recipe.good;
const [workout] = examples.workout.good;

const RECIPE_ROW = {
  id: 'chef-red-lentil-and-carrot-soup',
  title: 'Red lentil and carrot soup',
  by: 'chef',
  minutes: 30,
  serves: 4,
  course: 'lunch',
  figure: null,
};
const WORKOUT_ROW = {
  id: 'trainer-fifteen-minute-easy-mobility',
  title: 'Fifteen-minute easy mobility',
  by: 'trainer',
  minutes: 15,
  kit: 'none',
  focus: 'mobility',
  checkIn: 'yoga',
};

describe('a picture', () => {
  it('is read as the contract has it, and one that does not fit is not', () => {
    for (const good of examples.recipe.good) expect(RecipePictureSchema.parse(good)).toEqual(good);
    for (const good of examples.workout.good)
      expect(WorkoutPictureSchema.parse(good)).toEqual(good);
    for (const bad of examples.recipe.bad)
      expect(RecipePictureSchema.safeParse(bad).success).toBe(false);
    for (const bad of examples.workout.bad)
      expect(WorkoutPictureSchema.safeParse(bad).success).toBe(false);
  });

  it('on an item keeps its own kind’s fields', () => {
    expect(ItemPictureField.parse(recipe)).toEqual(recipe);
    expect(ItemPictureField.parse(workout)).toEqual(workout);
  });

  it('is on the library’s rows, and a broken one never loses the row', () => {
    const read = BookLibrarySchema.parse({
      recipes: [
        { ...RECIPE_ROW, picture: recipe },
        { ...RECIPE_ROW, picture: examples.recipe.bad[0] },
      ],
      workouts: [{ ...WORKOUT_ROW, picture: workout }],
    });
    expect(read.recipes.map((row) => row.picture)).toEqual([recipe, null]);
    expect(read.workouts.map((row) => row.picture)).toEqual([workout]);
  });

  it('is left out by a server before them, which is not the same as none', () => {
    const read = BookLibrarySchema.parse({ recipes: [RECIPE_ROW], workouts: [WORKOUT_ROW] });
    for (const row of [...read.recipes, ...read.workouts])
      expect(row).not.toHaveProperty('picture');
    const item = bookItemOf({
      id: 'b-1',
      content: {
        kind: 'recipe',
        title: 'Soup',
        minutes: 30,
        serves: 2,
        ingredients: [{ item: 'lentils', amount: '200 g' }],
        steps: ['Simmer.'],
        note: null,
      },
      by: null,
      shared: false,
      addedBy: null,
      createdAt: '2027-02-01T18:30:00.000Z',
    });
    expect(item).not.toBeNull();
    expect(item).not.toHaveProperty('picture');
  });
});
