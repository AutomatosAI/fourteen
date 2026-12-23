// The recipe pictures as they are read at the start (PRD-009 US-901): the list by its shape, each
// file from its own bytes, and whatever is wrong left out and logged, never a stop.

import { afterEach, describe, expect, it } from 'vitest';

import { createLogger } from '../../logger.js';
import { loadRecipePictures, NO_RECIPE_PICTURES, RECIPE_PICTURES_DIR } from '../pictures.js';
import { entryOf, folderOf, goodFolder, hashOf, largeOf, smallOf, taggedJpeg, type Folder } from './support/recipe-pictures.js';

const SOUP = 'chef-red-lentil-and-carrot-soup';
const OATS = 'app-overnight-oats';

const folders: Folder[] = [];
afterEach(() => {
  for (const folder of folders.splice(0)) folder.remove();
});

function load(folder: Folder) {
  folders.push(folder);
  const lines: Record<string, unknown>[] = [];
  const log = createLogger((line) => lines.push(JSON.parse(line) as Record<string, unknown>));
  return { pictures: loadRecipePictures(folder.dir, log), lines };
}

const filesOf = (id: string): Record<string, Buffer> => ({ [`${id}.large.jpg`]: largeOf(id), [`${id}.small.jpg`]: smallOf(id) });

describe('a list that is right', () => {
  it('gives each recipe its picture, named by the hash of each file’s bytes, and the bytes back', () => {
    const { pictures, lines } = load(goodFolder([SOUP, OATS]));
    expect(pictures.count).toBe(2);
    expect(pictures.of(SOUP)).toEqual({
      id: hashOf(largeOf(SOUP)), small: hashOf(smallOf(SOUP)), alt: `A plate of ${SOUP}`, width: 1200, height: 675,
    });
    expect(pictures.bytes(hashOf(largeOf(SOUP)))).toEqual(largeOf(SOUP));
    expect(pictures.bytes(hashOf(smallOf(OATS)))).toEqual(smallOf(OATS));
    expect(pictures.of('chef-nothing-here')).toBeNull();
    expect(pictures.bytes('0'.repeat(32))).toBeNull();
    expect(lines).toEqual([]);
  });

  it('may be empty, as the repository’s is until the pictures are made', () => {
    const { pictures, lines } = load(folderOf([]));
    expect([pictures.count, lines]).toEqual([0, []]);
    expect(RECIPE_PICTURES_DIR.endsWith('/server/assets/recipes/')).toBe(true);
    expect(NO_RECIPE_PICTURES.of(SOUP)).toBeNull();
  });
});

describe('a picture that is wrong is left out and logged, and the others stay', () => {
  const large = `${SOUP}.large.jpg`;
  const small = `${SOUP}.small.jpg`;
  const cases: readonly (readonly [string, object, Record<string, Buffer | null>, string])[] = [
    ['no words', { ...entryOf(SOUP), alt: '  ' }, {}, 'entry'],
    ['words over 200 characters', { ...entryOf(SOUP), alt: 'a'.repeat(201) }, {}, 'entry'],
    ['no model', { id: SOUP, alt: 'Soup' }, {}, 'entry'],
    ['a field more', { ...entryOf(SOUP), extra: 1 }, {}, 'entry'],
    ['an id that is a path', { ...entryOf(SOUP), id: '../secrets' }, {}, 'entry'],
    ['no large file', entryOf(SOUP), { [large]: null }, 'file'],
    ['no small file', entryOf(SOUP), { [small]: null }, 'file'],
    ['not a JPEG', entryOf(SOUP), { [large]: Buffer.from('a picture') }, 'not_jpeg'],
    ['cut short', entryOf(SOUP), { [small]: smallOf(SOUP).subarray(0, 20) }, 'not_jpeg'],
    ['the wrong large size', entryOf(SOUP), { [large]: taggedJpeg(1200, 676, 'x') }, 'pixels'],
    ['the wrong small size', entryOf(SOUP), { [small]: taggedJpeg(241, 240, 'x') }, 'pixels'],
    ['a large one over 150 KB', entryOf(SOUP), { [large]: taggedJpeg(1200, 675, 'x', 150_000) }, 'bytes'],
    ['a small one over 15 KB', entryOf(SOUP), { [small]: taggedJpeg(240, 240, 'x', 15_000) }, 'bytes'],
  ];

  it.each(cases)('%s', (_name, entry, changed, reason) => {
    const files = Object.entries({ ...filesOf(SOUP), ...changed, ...filesOf(OATS) }).filter((one): one is [string, Buffer] => one[1] !== null);
    const { pictures, lines } = load(folderOf([entry, entryOf(OATS)], Object.fromEntries(files)));
    expect(pictures.of(SOUP)).toBeNull();
    expect(pictures.of(OATS)).not.toBeNull();
    expect(pictures.count).toBe(1);
    expect(lines).toEqual([expect.objectContaining({ level: 'warn', event: 'recipe_picture.left_out', kind: reason })]);
  });

  it('a recipe named twice keeps its first', () => {
    const { pictures, lines } = load(folderOf([entryOf(SOUP), { ...entryOf(SOUP), alt: 'Another' }], filesOf(SOUP)));
    expect([pictures.count, pictures.of(SOUP)?.alt]).toEqual([1, `A plate of ${SOUP}`]);
    expect(lines).toEqual([expect.objectContaining({ kind: 'twice', call: SOUP })]);
  });

  it.each([['not JSON', '{'], ['not a list', '{"a":1}']])('a list that is %s gives none', (_name, list) => {
    const { pictures, lines } = load(folderOf(list));
    expect(pictures.count).toBe(0);
    expect(lines).toEqual([expect.objectContaining({ kind: 'list' })]);
  });

  it('no list at all gives none', () => {
    const lines: string[] = [];
    expect(loadRecipePictures('/nowhere-at-all/', createLogger((line) => lines.push(line))).count).toBe(0);
    expect(lines).toHaveLength(1);
  });
});
