// The library's recipe pictures (PRD-009 US-901; docs/api.md, "A recipe's picture"): two JPEGs a
// recipe in server/assets/recipes/, `<recipe id>.large.jpg` and `<recipe id>.small.jpg`, and
// pictures.json there with each recipe's id, the words VoiceOver reads and the model that made the
// picture. Read once when the server starts and kept: no request ever names a file on the disk.
//
// Each entry is checked by its shape, and each file from its own bytes: a JPEG of the exact size in
// pixels and no heavier than it may be. An entry with anything wrong is left out and logged, and
// never stops the server. A picture is named by the hash of its bytes, so a changed one is another.

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { z } from 'zod';

import type { Logger } from '../logger.js';
import { readJpeg } from '../photos/jpeg.js';
import { libraryId } from './library-store.js';
import type { RecipePicture } from './picture-schemas.js';

/** Beside src/ and beside dist/: the same two steps up from both. */
export const RECIPE_PICTURES_DIR = fileURLToPath(new URL('../../assets/recipes/', import.meta.url));
const LIST_FILE = 'pictures.json';

type Shape = Readonly<{ suffix: string; width: number; height: number; maxBytes: number }>;
/** For the recipe's page. */
const LARGE: Shape = { suffix: '.large.jpg', width: 1200, height: 675, maxBytes: 150_000 };
/** For a row. */
const SMALL: Shape = { suffix: '.small.jpg', width: 240, height: 240, maxBytes: 15_000 };

const Entry = z.strictObject({
  id: libraryId,
  alt: z.string().trim().min(1).max(200),
  model: z.string().trim().min(1).max(100),
});
type Entry = z.output<typeof Entry>;

export type RecipePictures = Readonly<{
  /** How many recipes have one. */
  count: number;
  /** The picture of a library recipe, by the recipe's id. */
  of: (recipeId: string) => RecipePicture | null;
  /** The JPEG an `id` or a `small` names. */
  bytes: (pictureId: string) => Buffer | null;
}>;

type Reason = 'list' | 'entry' | 'twice' | 'file' | 'not_jpeg' | 'pixels' | 'bytes';
type File = Readonly<{ id: string; bytes: Buffer }>;
type Loaded = Readonly<{ recipe: string; picture: RecipePicture; files: readonly File[] }>;

const idOf = (bytes: Buffer): string => createHash('sha256').update(bytes).digest('hex').slice(0, 32);

/** The file of this shape, or why it may not be served. */
function fileOf(dir: string, recipe: string, shape: Shape): File | Reason {
  let bytes: Buffer;
  try {
    bytes = readFileSync(`${dir}${recipe}${shape.suffix}`);
  } catch {
    return 'file';
  }
  if (bytes.length > shape.maxBytes) return 'bytes';
  const read = readJpeg(bytes);
  if (read.kind !== 'jpeg') return 'not_jpeg';
  if (read.width !== shape.width || read.height !== shape.height) return 'pixels';
  return { id: idOf(bytes), bytes };
}

function loadOne(dir: string, { id, alt }: Entry): Loaded | Reason {
  const large = fileOf(dir, id, LARGE);
  if (typeof large === 'string') return large;
  const small = fileOf(dir, id, SMALL);
  if (typeof small === 'string') return small;
  const picture = Object.freeze({ id: large.id, small: small.id, alt, width: LARGE.width, height: LARGE.height });
  return { recipe: id, picture, files: [large, small] };
}

/** The list as it is written, or null when it cannot be read as one. */
function listIn(dir: string): readonly unknown[] | null {
  try {
    const list = z.array(z.unknown()).safeParse(JSON.parse(readFileSync(`${dir}${LIST_FILE}`, 'utf8')));
    return list.success ? list.data : null;
  } catch {
    return null;
  }
}

/** The entries that are right, each recipe once; every other is logged and left out. */
function loadedIn(dir: string, log: Logger): readonly Loaded[] {
  const leftOut = (kind: Reason, call?: string): void => log.warn('recipe_picture.left_out', { kind, ...(call === undefined ? {} : { call }) });
  const list = listIn(dir);
  if (list === null) {
    leftOut('list');
    return [];
  }
  const named = new Set<string>();
  return list.flatMap((value) => {
    const entry = Entry.safeParse(value);
    if (!entry.success) {
      leftOut('entry');
      return [];
    }
    const { id } = entry.data;
    const loaded = named.has(id) ? 'twice' : loadOne(dir, entry.data);
    named.add(id);
    if (typeof loaded !== 'string') return [loaded];
    leftOut(loaded, id);
    return [];
  });
}

function picturesOf(loaded: readonly Loaded[]): RecipePictures {
  const byRecipe = new Map(loaded.map((one) => [one.recipe, one.picture]));
  const byId = new Map(loaded.flatMap((one) => one.files.map((file) => [file.id, file.bytes] as const)));
  return Object.freeze({
    count: byRecipe.size,
    of: (recipeId: string) => byRecipe.get(recipeId) ?? null,
    bytes: (pictureId: string) => byId.get(pictureId) ?? null,
  });
}

/** No picture at all: what a test that sets none is given. */
export const NO_RECIPE_PICTURES: RecipePictures = picturesOf([]);

/** The pictures in `dir` (ending in a slash), read and checked. */
export const loadRecipePictures = (dir: string, log: Logger): RecipePictures => picturesOf(loadedIn(dir, log));
