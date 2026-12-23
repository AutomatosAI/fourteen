// A recipe's picture on the phone (PRD-009 US-901): asked for by its id under a cap, only a JPEG,
// held in memory and never read twice while held, and never in the encrypted cache.

import { describe, expect, it, vi } from 'vitest';

import { familyOf, isPersistableKey, queryKeys } from '../../../api/query-keys';
import { PICTURES_HELD } from '../../../moves/use-moves';
import { createPhotoCache } from '../../../photos/photo-cache';
import { readRecipePicture, recipePictureUri, RECIPE_PICTURE_MOST_BYTES } from '../../library/api';
import { BookLibrarySchema } from '../../library/schemas';
import { recipeRow, workoutRow } from '../../library/__tests__/fixtures';
import examples from '../../../../server/contract/pictures.json';
import { RECIPE_PICTURES_HELD } from '../source';

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const ID = '0123456789abcdef0123456789abcdef';

describe('reading one', () => {
  it('asks for the id, under the contract’s size', async () => {
    const binary = vi.fn().mockResolvedValue({ bytes: JPEG });
    await expect(readRecipePicture({ binary } as never, ID)).resolves.toBe(JPEG);
    expect(binary).toHaveBeenCalledWith(
      expect.objectContaining({ method: 'GET', path: '/v1/book/library/pictures/{id}' }),
      { params: { id: ID }, maxBytes: RECIPE_PICTURE_MOST_BYTES },
    );
    expect(RECIPE_PICTURE_MOST_BYTES).toBe(150 * 1024);
  });

  it('draws only a JPEG', () => {
    expect(recipePictureUri(JPEG)).toMatch(/^data:image\/jpeg;base64,/);
    expect(() => recipePictureUri(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toThrow();
  });
});

describe('holding them', () => {
  it('reads one that is held only once, however many rows ask', async () => {
    const read = vi.fn().mockResolvedValue(JPEG);
    const cache = createPhotoCache(RECIPE_PICTURES_HELD, recipePictureUri);
    await Promise.all([cache.uriOf(ID, read), cache.uriOf(ID, read)]);
    await cache.uriOf(ID, read);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('keeps as many as it says it will, on purpose', async () => {
    const read = vi.fn().mockResolvedValue(JPEG);
    const cache = createPhotoCache(RECIPE_PICTURES_HELD, recipePictureUri);
    const ids = Array.from({ length: RECIPE_PICTURES_HELD }, (_, at) => `id-${at}`);
    for (const id of ids) await cache.uriOf(id, read);
    expect(ids.every((id) => cache.held(id) !== undefined)).toBe(true);
    expect(RECIPE_PICTURES_HELD).toBe(160);
    expect(PICTURES_HELD).toBe(96);
  });
});

describe('the encrypted cache', () => {
  it('never keeps a picture’s bytes', () => {
    const key = queryKeys.recipePicture(ID);
    expect(familyOf(key)).toBe('recipePicture');
    expect(isPersistableKey(key)).toBe(false);
  });

  it('keeps a list that names its pictures and holds none of them', () => {
    const kept = JSON.stringify(
      BookLibrarySchema.parse({
        recipes: [recipeRow({ picture: { ...examples.recipe.good[0], bytes: 'data:x' } })],
        workouts: [workoutRow({ picture: { ...examples.workout.good[0], uri: 'data:x' } })],
      }),
    );
    expect(kept).toContain(examples.recipe.good[0]!.small);
    expect(kept).not.toContain('data:');
  });
});
