// Recipes' pictures, held in memory only (src/photos/photo-cache.ts): never in the persisted query
// cache or the encrypted store. They are about a dish and no person, and an id is the same bytes for
// good, so what is held stays right.

import { createPhotoCache } from '../../photos/photo-cache';
import type { PictureSource } from '../../moves/use-moves';
import { readRecipePicture, recipePictureUri } from '../library/api';

/**
 * Held at once, on purpose far over the photos' 40: the library has 48 recipes, each a small picture
 * (at most 15 KB) and a large one (at most 150 KB), so 160 holds all 96 with room for more recipes,
 * and scrolling back or opening a page again reads nothing twice. All of them are about 8 MB. A saved
 * or shared copy has the same ids as the library's.
 */
export const RECIPE_PICTURES_HELD = 160;

export const recipePictures: PictureSource = Object.freeze({
  cache: createPhotoCache(RECIPE_PICTURES_HELD, recipePictureUri),
  read: readRecipePicture,
});
