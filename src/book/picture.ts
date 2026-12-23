// The pictures on a recipe and a workout (PRD-009 US-901, US-902; docs/api.md, "A recipe's picture"
// and "A workout's picture"), read with zod. The server's side is server/src/book/picture-schemas.ts;
// both are held to one file of examples, server/contract/pictures.json. A picture is named, never
// sent: its id, its size and its words. Two kinds of nothing are told apart: `null` (none, or one this
// version cannot read) has a stand-in drawn in its room (pictures/stand.ts); left out, by a server
// before pictures, the row or the page is drawn as it was before them.

import { z } from 'zod';

import { line } from './content';

/** The first 32 hex digits of the picture's SHA-256: the same id is always the same bytes. */
const RecipePictureId = z.string().regex(/^[0-9a-f]{32}$/);
const Side = z.number().int().min(1).max(4096);

export const RecipePictureSchema = z.object({
  /** The large one, `width` by `height`. */
  id: RecipePictureId,
  /** The square one, for a row. */
  small: RecipePictureId,
  /** What it shows, for a person who does not see it. */
  alt: line(1, 200),
  width: Side,
  height: Side,
});
export type RecipePicture = z.infer<typeof RecipePictureSchema>;

/** A move's own picture, read where every move's is (src/moves/routes.ts), and the move it shows. */
export const WorkoutPictureSchema = z.object({
  id: z.string().uuid(),
  width: Side,
  height: Side,
  move: line(1, 60),
});
export type WorkoutPicture = z.infer<typeof WorkoutPictureSchema>;

/** As a recipe's row carries it. */
export const RecipePictureField = RecipePictureSchema.nullable().optional().catch(null);
/** As a workout's row carries it. */
export const WorkoutPictureField = WorkoutPictureSchema.nullable().optional().catch(null);
/** As an item of either kind carries it. */
export const ItemPictureField = z
  .union([RecipePictureSchema, WorkoutPictureSchema])
  .nullable()
  .optional()
  .catch(null);
