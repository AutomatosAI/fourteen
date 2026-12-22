// The library's answers as the server sends them (docs/api.md, "The recipes and workouts library"),
// for the tests. The items are made up.

import { RECIPE, WORKOUT } from '../../__tests__/fixtures';

type Overrides = Readonly<Record<string, unknown>>;

export const recipeRow = (overrides: Overrides = {}) => ({
  id: 'chef-lentil-soup',
  title: 'Lentil soup',
  by: 'chef',
  minutes: 30,
  serves: 4,
  course: 'lunch',
  figure: { kcal: 420, protein: 21 },
  picture: null,
  ...overrides,
});

export const workoutRow = (overrides: Overrides = {}) => ({
  id: 'trainer-easy-legs',
  title: 'Easy legs',
  by: 'trainer',
  minutes: 20,
  kit: 'none',
  focus: 'legs',
  checkIn: 'strength',
  picture: null,
  ...overrides,
});

export const libraryRecipe = (overrides: Overrides = {}) => ({
  id: 'chef-tray-bake',
  by: 'chef',
  content: RECIPE,
  checkIn: null,
  picture: null,
  ...overrides,
});

export const libraryWorkout = (overrides: Overrides = {}) => ({
  id: 'trainer-twenty-minutes',
  by: 'trainer',
  content: WORKOUT,
  checkIn: 'hiit',
  picture: null,
  ...overrides,
});
