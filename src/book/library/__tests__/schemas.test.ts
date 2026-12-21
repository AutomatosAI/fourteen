// The library's answers as the phone reads them (PRD-007): a row it cannot read, whose title the
// safety gate holds back or whose author it does not know is left out and never breaks the list, and
// an item is shown whole or not at all.

import { describe, expect, it } from 'vitest';

import { HELD_WORKOUT, RECIPE } from '../../__tests__/fixtures';
import { isLibraryId } from '../id';
import { BookLibrarySchema, LibraryItemAnswerSchema } from '../schemas';
import { libraryRecipe, libraryWorkout, recipeRow, workoutRow } from './fixtures';

describe('an id of the library', () => {
  it('starts with who wrote it, so an item of the book is never taken for one', () => {
    for (const id of ['chef-lentil-soup', 'trainer-legs-20', 'app-dal']) {
      expect(isLibraryId(id), id).toBe(true);
    }
    const others = [
      'deadbeef-cafe-4abc-9def-abcdefabcdef',
      'b-1',
      'chef',
      'chef-',
      'Chef-soup',
      'chef-soup/1',
      'chef--soup',
      `chef-${'a'.repeat(60)}`,
      '',
    ];
    for (const id of others) expect(isLibraryId(id), id).toBe(false);
  });
});

describe('the list', () => {
  it('is a row for each recipe and each workout', () => {
    const answer = { recipes: [recipeRow()], workouts: [workoutRow()] };
    expect(BookLibrarySchema.parse(answer)).toEqual(answer);
  });

  it('leaves out a row it cannot read, and keeps the rest', () => {
    const { recipes, workouts } = BookLibrarySchema.parse({
      recipes: [
        recipeRow({ course: 'supper' }),
        recipeRow({ id: 'soup' }),
        recipeRow({ title: '' }),
        'soup',
        recipeRow({ id: 'chef-kept' }),
      ],
      workouts: [workoutRow({ kit: 'kettlebell' }), workoutRow({ minutes: 0 }), workoutRow()],
    });
    expect(recipes.map((row) => row.id)).toEqual(['chef-kept']);
    expect(workouts.map((row) => row.id)).toEqual(['trainer-easy-legs']);
  });

  it('leaves out a title the safety gate holds back, and one whose author it does not know', () => {
    const { recipes } = BookLibrarySchema.parse({
      recipes: [
        recipeRow({ title: 'Have a beer tonight.' }),
        recipeRow({ by: 'physio' }),
        recipeRow({ by: null }),
        recipeRow({ by: 'app', id: 'app-kept' }),
      ],
      workouts: [],
    });
    expect(recipes.map((row) => row.id)).toEqual(['app-kept']);
  });

  it('keeps a recipe whose figure it cannot read, without it, and a check-in it does not know as gym', () => {
    const { recipes, workouts } = BookLibrarySchema.parse({
      recipes: [recipeRow({ figure: { kcal: -1, protein: 3 } }), recipeRow({ figure: null })],
      workouts: [workoutRow({ checkIn: 'rowing' })],
    });
    expect(recipes.map((row) => row.figure)).toEqual([null, null]);
    expect(workouts.map((row) => row.checkIn)).toEqual(['strength']);
  });

  it('is a broken answer when a list is missing', () => {
    expect(BookLibrarySchema.safeParse({ recipes: [] }).success).toBe(false);
    expect(BookLibrarySchema.safeParse({ recipes: 'all', workouts: [] }).success).toBe(false);
  });
});

describe('one item', () => {
  it('is its content, who wrote it and a workout’s kind of check-in', () => {
    expect(LibraryItemAnswerSchema.parse({ item: libraryWorkout() })).toEqual(libraryWorkout());
    expect(LibraryItemAnswerSchema.parse({ item: libraryRecipe() })).toEqual(libraryRecipe());
  });

  it('is no item with a word the gate holds back, no author it knows, or content it cannot read', () => {
    const wrong = [
      libraryWorkout({ content: HELD_WORKOUT }),
      libraryRecipe({ content: { ...RECIPE, steps: ['Have a beer tonight.'] } }),
      libraryRecipe({ by: 'robot' }),
      libraryRecipe({ id: 'b-1' }),
      libraryRecipe({ content: { kind: 'poem' } }),
      null,
    ];
    for (const item of wrong)
      expect(LibraryItemAnswerSchema.safeParse({ item }).success).toBe(false);
  });
});
