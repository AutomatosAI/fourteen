// The library's answers (docs/api.md, "The recipes and workouts library"), read with zod. The words
// are a coach's, so they go through the safety gate as they are parsed (../screen-content.ts): a row
// whose title is held back is left out of the list, and an item with any of its words held back is no
// item, so no unscreened text is held past this file, in memory or in the persisted cache. A row this
// version cannot read is left out too, never the whole list: one with an author it does not know could
// not say who wrote it (FR-14).

import { z } from 'zod';

import { FigureSchema } from '../../recipe-figures/schemas';
import { CheckInTypeSchema } from '../../today/schemas';
import { FOCUSES, KITS } from '../ask';
import { ItemPictureField, RecipePictureField, WorkoutPictureField } from '../picture';
import { BY } from '../schemas';
import { ContentSchema, RecipeSchema, WorkoutSchema } from '../content';
import { screenedContent, screenedLine } from '../screen-content';
import { isLibraryId } from './id';

/** What a recipe is for, in the order a day has them. */
export const COURSES = ['breakfast', 'lunch', 'dinner', 'snack', 'drink'] as const;
export type Course = (typeof COURSES)[number];
export type Kit = (typeof KITS)[number];
export type Focus = (typeof FOCUSES)[number];

/** The most of one kind the list is read with: far past what is in it. */
export const ROWS_MOST = 1_000;

const Id = z.string().refine(isLibraryId, 'an id of the library');
const By = z.enum(BY);

const RecipeRowSchema = z.object({
  id: Id,
  title: RecipeSchema.shape.title,
  by: By,
  minutes: RecipeSchema.shape.minutes,
  serves: RecipeSchema.shape.serves,
  course: z.enum(COURSES),
  /** A portion's, worked out by the server; none while it has no values for one of its foods. */
  figure: FigureSchema.nullable().catch(null),
  picture: RecipePictureField,
});
export type RecipeRow = z.infer<typeof RecipeRowSchema>;

const WorkoutRowSchema = z.object({
  id: Id,
  title: WorkoutSchema.shape.title,
  by: By,
  minutes: WorkoutSchema.shape.minutes,
  kit: z.enum(KITS),
  focus: z.enum(FOCUSES),
  /** The kind of check-in its finish offers first; none this version knows is gym's. */
  checkIn: CheckInTypeSchema.catch('strength'),
  picture: WorkoutPictureField,
});
export type WorkoutRow = z.infer<typeof WorkoutRowSchema>;

/** The row when it can be read and its title may be shown, as a list of one; else none. */
function shownRow<T extends Readonly<{ title: string }>>(
  read: z.SafeParseReturnType<unknown, T>,
): readonly T[] {
  const title = read.success ? screenedLine(read.data.title) : null;
  return read.success && title !== null ? [{ ...read.data, title }] : [];
}

const Rows = z.array(z.unknown()).max(ROWS_MOST);

export const BookLibrarySchema = z.object({
  recipes: Rows.transform((rows) =>
    rows.flatMap((row) => shownRow(RecipeRowSchema.safeParse(row))),
  ),
  workouts: Rows.transform((rows) =>
    rows.flatMap((row) => shownRow(WorkoutRowSchema.safeParse(row))),
  ),
});
export type BookLibrary = z.infer<typeof BookLibrarySchema>;

const RawItemSchema = z.object({
  id: Id,
  by: By,
  content: ContentSchema,
  /** A workout's kind of check-in; none for a recipe. */
  checkIn: CheckInTypeSchema.nullable().catch(null),
  picture: ItemPictureField,
});
export type LibraryItem = z.infer<typeof RawItemSchema>;

/** `{ item }`; one that cannot be read, or whose words are held back, is an invalid answer. */
export const LibraryItemAnswerSchema = z
  .object({ item: RawItemSchema })
  .transform(({ item }, context) => {
    const content = screenedContent(item.content);
    if (content === null) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: 'an item that may be shown' });
      return z.NEVER;
    }
    return { ...item, content };
  });
