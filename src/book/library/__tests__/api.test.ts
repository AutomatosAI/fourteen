// The library's two calls (PRD-007): what they ask, how their answers are read, and that nothing of
// the person's goes with them.

import { describe, expect, it } from 'vitest';

import { fakeServer, refused } from '../../../onboarding/__tests__/fake-server';
import { HELD_WORKOUT } from '../../__tests__/fixtures';
import { readBookLibrary, readLibraryItem } from '../api';
import { libraryRecipe, libraryWorkout, recipeRow, workoutRow } from './fixtures';

describe('the library’s calls', () => {
  it('read the list, and one item by its id, with no body', async () => {
    const list = { recipes: [recipeRow()], workouts: [workoutRow()] };
    const server = fakeServer({
      'GET /v1/book/library': { status: 200, body: list },
      'GET /v1/book/library/chef-tray-bake': { status: 200, body: { item: libraryRecipe() } },
    });
    expect(await readBookLibrary(server.client)).toEqual(list);
    expect(await readLibraryItem(server.client, 'chef-tray-bake')).toEqual(libraryRecipe());
    expect(server.calls()).toEqual(['GET /v1/book/library', 'GET /v1/book/library/chef-tray-bake']);
    expect(server.bodies()).toEqual([undefined, undefined]);
  });

  it('fail with their own kind: gone for an item not there, invalid for one that may not be shown', async () => {
    const server = fakeServer({
      'GET /v1/book/library/chef-gone': refused(404, 'item_not_found'),
      'GET /v1/book/library/trainer-held': {
        status: 200,
        body: { item: libraryWorkout({ content: HELD_WORKOUT }) },
      },
    });
    await expect(readLibraryItem(server.client, 'chef-gone')).rejects.toMatchObject({
      kind: 'not_found',
      code: 'item_not_found',
    });
    await expect(readLibraryItem(server.client, 'trainer-held')).rejects.toMatchObject({
      kind: 'invalid_response',
    });
  });
});
