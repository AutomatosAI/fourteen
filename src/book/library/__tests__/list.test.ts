// What the library shows (PRD-007): recipes in a card for each meal and workouts in one for each kit,
// narrowed by the pills, each row with its line.

import { describe, expect, it } from 'vitest';

import { BOOK_COPY } from '../../strings';
import {
  coursesIn,
  focusesIn,
  kitsIn,
  recipeLine,
  recipeShelves,
  stillOffered,
  workoutLine,
  workoutShelves,
} from '../list';
import { BookLibrarySchema } from '../schemas';
import { BOOK_LIBRARY_COPY } from '../strings';
import { recipeRow, workoutRow } from './fixtures';

const { recipes, workouts } = BookLibrarySchema.parse({
  recipes: [
    recipeRow({ id: 'chef-pancakes', title: 'Pancakes', course: 'breakfast' }),
    recipeRow({ id: 'chef-wraps', title: 'Wraps' }),
    recipeRow({ id: 'chef-soup', title: 'Soup' }),
    recipeRow({ id: 'app-fizz', title: 'Fizz', course: 'drink', by: 'app', figure: null }),
  ],
  workouts: [
    workoutRow({ id: 'trainer-legs', title: 'Legs' }),
    workoutRow({ id: 'trainer-core', title: 'Core', focus: 'core' }),
    workoutRow({ id: 'app-gym', title: 'Gym basics', kit: 'gym', by: 'app' }),
  ],
});
const drawn = (shelves: ReturnType<typeof recipeShelves>) =>
  shelves.map((shelf) => [shelf.label, shelf.rows.map((row) => row.title)]);

describe('the recipes', () => {
  it('are in a card for each meal there is, in the day’s order, the server’s order in each', () => {
    expect(drawn(recipeShelves(recipes, null, true))).toEqual([
      ['Breakfast', ['Pancakes']],
      ['Lunch', ['Wraps', 'Soup']],
      ['Drinks', ['Fizz']],
    ]);
    expect(coursesIn(recipes)).toEqual(['breakfast', 'lunch', 'drink']);
  });

  it('are one meal’s when it is picked, and no card when there is none of it', () => {
    expect(drawn(recipeShelves(recipes, 'lunch', true))).toEqual([['Lunch', ['Wraps', 'Soup']]]);
    expect(recipeShelves(recipes, 'dinner', true)).toEqual([]);
  });

  it('say how long, how many they serve and the figure, which goes with the switch', () => {
    const [pancakes, , , fizz] = recipes;
    expect(recipeLine(pancakes!, true)).toBe('30 min · Serves 4 · 420 kcal · 21 g protein');
    expect(recipeLine(pancakes!, false)).toBe('30 min · Serves 4');
    expect(recipeLine(fizz!, true)).toBe(`30 min · Serves 4 · ${BOOK_COPY.fromApp}`);
  });
});

describe('the workouts', () => {
  it('are in a card for each kit there is', () => {
    expect(drawn(workoutShelves(workouts, { focus: null, kit: null }))).toEqual([
      ['No kit', ['Legs', 'Core']],
      ['A gym', ['Gym basics']],
    ]);
    expect(kitsIn(workouts)).toEqual(['none', 'gym']);
    expect(focusesIn(workouts)).toEqual(['legs', 'core']);
  });

  it('are narrowed by a focus and a kit together', () => {
    expect(drawn(workoutShelves(workouts, { focus: 'legs', kit: null }))).toEqual([
      ['No kit', ['Legs']],
      ['A gym', ['Gym basics']],
    ]);
    expect(drawn(workoutShelves(workouts, { focus: 'legs', kit: 'gym' }))).toEqual([
      ['A gym', ['Gym basics']],
    ]);
    expect(workoutShelves(workouts, { focus: 'core', kit: 'gym' })).toEqual([]);
  });

  it('say how long and what for, and that the app’s own come with it', () => {
    expect(workoutLine(workouts[0]!)).toBe('20 min · Legs');
    expect(workoutLine(workouts[2]!)).toBe(`20 min · Legs · ${BOOK_COPY.fromApp}`);
  });
});

describe('a pick', () => {
  it('is kept while the list still offers it, and is none once a refreshed list does not', () => {
    expect(stillOffered('drink', coursesIn(recipes))).toBe('drink');
    expect(stillOffered('drink', coursesIn(recipes.slice(0, 3)))).toBeNull();
    expect(stillOffered(null, coursesIn(recipes))).toBeNull();
  });
});

describe('the words', () => {
  it('name the library by its kind, and what to do when the filters leave nothing', () => {
    expect(BOOK_LIBRARY_COPY.title('workout')).toBe('Workout library');
    expect(BOOK_LIBRARY_COPY.title('recipe')).toBe('Recipe library');
    expect(BOOK_LIBRARY_COPY.none('Trainer')).toContain('ask Trainer for one');
  });
});
