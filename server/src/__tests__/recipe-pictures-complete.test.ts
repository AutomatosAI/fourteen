// Every library recipe has a picture (PRD-009 US-901): held from the first picture in
// server/assets/recipes/pictures.json. While that list is empty the check passes and says so. From the
// first one it fails on any recipe without a picture, on one the server leaves out (no words, a wrong
// size in pixels or bytes, no file) and on one for no library recipe.

import { readFileSync } from 'node:fs';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createBookLibraryStore } from '../book/library-store.js';
import { loadRecipePictures, RECIPE_PICTURES_DIR } from '../book/pictures.js';
import { entryOf, folderOf, goodFolder, smallOf, taggedJpeg } from '../book/__tests__/support/recipe-pictures.js';
import { createLogger } from '../logger.js';
import { testDb, type TestDb } from './support/pglite-db.js';

let db: TestDb;
let recipes: readonly string[];

beforeAll(async () => {
  db = await testDb();
  const items = await createBookLibraryStore(db).all();
  recipes = items.filter((item) => item.kind === 'recipe').map((item) => item.id);
});
afterAll(() => db.close());

const listed = (dir: string): readonly unknown[] => JSON.parse(readFileSync(`${dir}pictures.json`, 'utf8')) as unknown[];

/** What is missing or wrong in a folder of pictures; nothing while its list is empty. */
function problemsIn(dir: string, ids: readonly string[]): readonly string[] {
  const entries = listed(dir);
  if (entries.length === 0) return [];
  const wrong: string[] = [];
  const pictures = loadRecipePictures(dir, createLogger((line) => wrong.push(line)));
  const without = ids.filter((id) => pictures.of(id) === null).map((id) => `no picture: ${id}`);
  const spare = entries.length - ids.filter((id) => pictures.of(id) !== null).length;
  return [...wrong, ...without, ...(spare === 0 ? [] : [`${spare} in the list for no library recipe, or twice`])];
}

const none = listed(RECIPE_PICTURES_DIR).length === 0;

describe('the repository’s recipe pictures', () => {
  it(none ? 'passes with no pictures yet: the list is empty' : 'has one for every library recipe, each right and with words', () => {
    expect(recipes.length).toBeGreaterThan(0);
    expect(problemsIn(RECIPE_PICTURES_DIR, recipes)).toEqual([]);
  });
});

describe('what the check refuses once there is a picture', () => {
  const two = ['chef-one', 'chef-two'];
  const check = (folder: ReturnType<typeof folderOf>): readonly string[] => {
    try {
      return problemsIn(folder.dir, two);
    } finally {
      folder.remove();
    }
  };
  const files = { 'chef-one.large.jpg': taggedJpeg(1200, 675, 'one'), 'chef-one.small.jpg': smallOf('one') };

  it('takes a folder with one for each', () => {
    expect(check(goodFolder(two))).toEqual([]);
  });

  it('fails on a recipe without one', () => {
    expect(check(goodFolder(['chef-one']))).toEqual(['no picture: chef-two']);
  });

  it('fails on one over its size', () => {
    const big = { ...files, 'chef-one.small.jpg': taggedJpeg(240, 240, 'one', 15_000) };
    expect(check(folderOf([entryOf('chef-one')], big)).join()).toContain('"kind":"bytes"');
  });

  it('fails on one with no words', () => {
    expect(check(folderOf([{ ...entryOf('chef-one'), alt: '' }], files)).join()).toContain('"kind":"entry"');
  });

  it('fails on one for no library recipe', () => {
    expect(check(goodFolder([...two, 'chef-three']))).toEqual(['1 in the list for no library recipe, or twice']);
  });
});
