// Which picture or stand-in a row has (PRD-009 US-901, US-902), and the line under a list.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import examples from '../../../../server/contract/pictures.json';
import { MOVES_COPY } from '../../../moves/strings';
import { RECIPE, WORKOUT } from '../../__tests__/fixtures';
import { workoutShelves, recipeShelves } from '../../library/list';
import { BookLibrarySchema } from '../../library/schemas';
import { recipeRow, workoutRow } from '../../library/__tests__/fixtures';
import { BOOK_COPY } from '../../strings';
import { itemStand, kitOf, listNote, recipePictureOf, recipeStand, workoutStand } from '../stand';

const recipe = examples.recipe.good[0]!;
const workout = examples.workout.good[0]!;

describe('a recipe’s square', () => {
  it('is its small picture, a plate with none, and no square from a server before pictures', () => {
    expect(recipeStand(recipe)).toEqual({ kind: 'recipe', id: recipe.small });
    expect(recipeStand(null)).toEqual({ kind: 'plate' });
    expect(recipeStand(undefined)).toBeNull();
  });

  it('is never a workout’s picture', () => {
    expect(recipeStand(workout)).toEqual({ kind: 'plate' });
    expect(recipePictureOf(workout)).toBeNull();
    expect(recipePictureOf(recipe)).toEqual(recipe);
  });
});

describe('a workout’s square', () => {
  it('is its move’s picture, its kit’s icon with none, and no square from a server before', () => {
    // the kit goes with it: its icon stands in while the picture is on its way, and if it fails
    expect(workoutStand(workout, 'gym')).toEqual({ kind: 'move', id: workout.id, kit: 'gym' });
    expect(workoutStand(null, 'band')).toEqual({ kind: 'kit', kit: 'band' });
    expect(workoutStand(recipe, 'none')).toEqual({ kind: 'kit', kit: 'none' });
    expect(workoutStand(undefined, 'none')).toBeNull();
  });

  it('reads a book workout’s kit from its words', () => {
    expect(kitOf([])).toBe('none');
    expect(kitOf(['a mat', 'a chair'])).toBe('none');
    expect(kitOf(['Dumbbells', 'a mat'])).toBe('dumbbells');
    expect(kitOf(['a resistance band'])).toBe('band');
    expect(kitOf(['a bench', 'dumbbells'])).toBe('gym');
    expect(kitOf(['kettlebell'])).toBe('gym');
  });
});

describe('a copy kept from the library', () => {
  const sql = readFileSync(
    join(__dirname, '../../../../server/migrations/1797984000000_fourteen-book-library.sql'),
    'utf8',
  );
  const rows = [
    ...sql.matchAll(/\('([^']+)', 'workout', '[^']+', NULL, '([^']+)'[^$]*\$item\$(.*?)\$item\$/gs),
  ];

  it('has the same kit’s icon as the library’s own row', () => {
    expect(rows.length).toBeGreaterThan(20);
    for (const [, id, kit, content] of rows) {
      expect(kitOf((JSON.parse(content!) as { kit: string[] }).kit), id).toBe(kit);
    }
  });
});

describe('a saved item', () => {
  it('has the square of its kind', () => {
    expect(itemStand({ content: RECIPE, picture: null })).toEqual({ kind: 'plate' });
    expect(itemStand({ content: WORKOUT, picture: null })).toEqual({ kind: 'kit', kit: 'none' });
    expect(itemStand({ content: WORKOUT })).toBeNull();
  });
});

describe('the library’s rows', () => {
  const { recipes, workouts } = BookLibrarySchema.parse({
    recipes: [recipeRow({ picture: recipe }), recipeRow({ id: 'chef-plain', title: 'Plain' })],
    workouts: [
      workoutRow({ picture: workout }),
      workoutRow({ id: 'app-gym', title: 'Gym', kit: 'gym' }),
    ],
  });

  it('each carry what their square holds', () => {
    const [shelf] = recipeShelves(recipes, null, false);
    expect(shelf!.rows.map((row) => row.stand)).toEqual([
      { kind: 'recipe', id: recipe.small },
      { kind: 'plate' },
    ]);
    const stands = workoutShelves(workouts, { focus: null, kit: null }).flatMap((each) =>
      each.rows.map((row) => row.stand),
    );
    expect(stands).toEqual([
      { kind: 'move', id: workout.id, kit: 'none' },
      { kind: 'kit', kit: 'gym' },
    ]);
  });
});

describe('the line under a list', () => {
  it('is there only when the list has a picture to speak of', () => {
    expect(listNote('recipe', [{ kind: 'plate' }, { kind: 'recipe', id: 'a' }])).toBe(
      BOOK_COPY.picturesByAi,
    );
    expect(listNote('recipe', [{ kind: 'plate' }, null])).toBeNull();
    expect(listNote('workout', [{ kind: 'move', id: 'a', kit: 'none' }])).toBe(MOVES_COPY.rowsFrom);
    expect(listNote('workout', [{ kind: 'kit', kit: 'none' }])).toBeNull();
    expect(listNote('workout', [])).toBeNull();
  });
});
