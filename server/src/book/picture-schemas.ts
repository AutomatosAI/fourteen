// The pictures on a recipe and a workout (PRD-009 US-901 and US-902; docs/api.md, "A recipe's
// picture" and "A workout's picture"): what the library's rows, an item of it and the book's items
// carry in `picture`. The app's side is src/book/picture.ts there; both are held to one file of
// examples, server/contract/pictures.json. Pure.

import { z } from 'zod';

/** A recipe picture's id: the first 32 hex digits of the SHA-256 of its JPEG's bytes. */
export const recipePictureId = z.string().regex(/^[0-9a-f]{32}$/u);

const side = z.number().int().min(1).max(4096);

/** `id` is the large one, `width` by `height`; `small` is the square one for a row. */
export const recipePicture = z.strictObject({
  id: recipePictureId,
  small: recipePictureId,
  alt: z.string().min(1).max(200),
  width: side,
  height: side,
});
export type RecipePicture = z.output<typeof recipePicture>;

/** A move's picture (GET /v1/moves/pictures/{id}) and the name of the move it shows. */
export const workoutPicture = z.strictObject({ id: z.uuid(), width: side, height: side, move: z.string().min(1).max(60) });
export type WorkoutPicture = z.output<typeof workoutPicture>;

/** wger's exercises whose pictures carry another owner's mark: never on a row. */
export const NEVER_ON_A_ROW: readonly number[] = Object.freeze([984, 1230, 1231]);
