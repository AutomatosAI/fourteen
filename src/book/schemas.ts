// The book's answers (docs/api.md, The book), read with zod. An item this version cannot read, or
// whose words the safety gate holds back, is left out of its list, never the whole answer: a
// coach's words, or what another member shared, are screened as they are parsed
// (screen-content.ts), so no unscreened text is held past this file, in memory or in the
// persisted cache. A draft that does not fit the shape, or is held back, is never shown: the app
// says it could not and offers again.

import { z } from 'zod';

import { MemberRefSchema } from '../group/member-ref';
import { ItemPictureField } from './picture';
import { ContentSchema, RecipeSchema, WorkoutSchema, type Content } from './content';
import { screenedContent } from './screen-content';

/** Who wrote it: a coach, the app (the library's own that came with it), or nobody named. */
export const BY = ['trainer', 'chef', 'app'] as const;
export const BySchema = z.enum(BY).nullable();
export type By = z.infer<typeof BySchema>;

/** The most a person keeps (409 book_full past it), and so the most a list holds. */
export const BOOK_MOST = 100;
/** A group's book holds what its members shared: at most 20 people's books. */
const GROUP_BOOK_MOST = BOOK_MOST * 20;

const RawItemSchema = z.object({
  id: z.string().min(1).max(200),
  content: ContentSchema,
  by: BySchema.catch(null),
  shared: z.boolean(),
  addedBy: MemberRefSchema.nullable().catch(null),
  /**
   * The person's own item: the ids of the groups it is shared in (PRD-003 US-301). Absent from a
   * server before several groups, and from the group's part.
   */
  sharedIn: z.array(z.string().min(1).max(200)).max(10).optional().catch(undefined),
  createdAt: z.string().datetime({ offset: true }),
  /** Its picture, by the content's kind (PRD-009); null for none, or from a server before them. */
  picture: ItemPictureField,
});
export type BookItem = z.infer<typeof RawItemSchema>;

/** One item, or null for one this version cannot read or whose words are held back. */
export function bookItemOf(value: unknown): BookItem | null {
  const read = RawItemSchema.safeParse(value);
  if (!read.success) return null;
  const content = screenedContent(read.data.content);
  return content === null ? null : { ...read.data, content };
}

const ItemsSchema = (most: number) =>
  z
    .array(z.unknown())
    .max(most)
    .transform((values) =>
      values.map(bookItemOf).filter((item): item is BookItem => item !== null),
    );

export const BookSchema = z.object({
  mine: ItemsSchema(BOOK_MOST),
  group: ItemsSchema(GROUP_BOOK_MOST).catch([]),
});
export type Book = z.infer<typeof BookSchema>;

/** `201 { item }`: a kept item, or a copy; one that cannot be read is an invalid answer. */
export const ItemAnswerSchema = z.object({ item: z.unknown() }).transform((answer, context) => {
  const item = bookItemOf(answer.item);
  if (item === null) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'an item the app can read' });
    return z.NEVER;
  }
  return item;
});

/** A draft as the server answers it, before the gate: the right kind, whole, or nothing. */
export const DraftAnswerSchema = {
  workout: z.object({ draft: WorkoutSchema }),
  recipe: z.object({ draft: RecipeSchema }),
} as const;

/** A draft read: shown, held back by the gate, or not a whole one (never shown). */
export type DraftRead<T extends Content> =
  | Readonly<{ kind: 'draft'; content: T }>
  | Readonly<{ kind: 'held' }>
  | Readonly<{ kind: 'unreadable' }>;
