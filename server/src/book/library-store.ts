// The recipes and workouts library (PRD-007; docs/api.md, "The recipes and workouts library"): what
// Chef and Trainer wrote once for everyone, and the ones that came with the app before it, kept in
// `book_library` (migrations/1797984000000_fourteen-book-library.sql). It is not the moves library
// (src/library/). Nothing in it is about a person, and nothing here writes: an item is added or
// changed by a migration (README.md, "Adding to the recipes and workouts library").
//
// Every row read is checked with zod, its content by the book's own schema (content.ts): a row it
// cannot read is left out, as the book leaves one out. Every statement is parameterised.

import { z } from 'zod';

import { FOCUSES, KITS } from '../drafts/asks.js';
import type { Db } from '../people/db.js';
import { CHECK_IN_TYPES, type CheckInType } from '../scoring/person.js';
import { draftContent, type Content, type Recipe, type Workout } from './content.js';
import { WRITERS, type Writer } from './store.js';

/** What a recipe is for, in the order the library lists them. */
export const COURSES = ['breakfast', 'lunch', 'dinner', 'snack', 'drink'] as const;
export type Course = (typeof COURSES)[number];
export type Kit = (typeof KITS)[number];
export type Focus = (typeof FOCUSES)[number];

/** An item's id, as the table holds it (book_library_id_shape): who wrote it, then words and numbers,
 * joined by dashes. Never a uuid, which an item in someone's book has. */
export const libraryId = z
  .string()
  .max(64)
  .regex(new RegExp(`^(${WRITERS.join('|')})(-[a-z0-9]+)+$`, 'u'));

type Every = Readonly<{ id: string; by: Writer }>;
export type LibraryRecipe = Every & Readonly<{ kind: 'recipe'; content: Recipe; course: Course }>;
export type LibraryWorkout = Every & Readonly<{ kind: 'workout'; content: Workout; kit: Kit; focus: Focus; checkIn: CheckInType }>;
export type LibraryItem = LibraryRecipe | LibraryWorkout;

export interface BookLibraryStore {
  /** Every item, in the order it is listed: recipes by course and title; workouts by kit, length and title. */
  all(): Promise<readonly LibraryItem[]>;
  one(id: string): Promise<LibraryItem | null>;
  /** Whether the library holds this very content, written by `by`. */
  holds(content: Content, by: Writer): Promise<boolean>;
}

const ItemRow = z.object({
  id: z.string(),
  written_by: z.enum(WRITERS),
  course: z.enum(COURSES).nullable(),
  kit: z.enum(KITS).nullable(),
  focus: z.enum(FOCUSES).nullable(),
  check_in: z.enum(CHECK_IN_TYPES).nullable(),
  content: z.unknown(),
});
const HoldsRow = z.object({ holds: z.boolean() });

const COLUMNS = 'id, written_by, course, kit, focus, check_in, content';

/** The row as an item; null when a column, its content or what goes with its kind cannot be read. */
function itemOfRow(value: unknown): LibraryItem | null {
  const columns = ItemRow.safeParse(value);
  if (!columns.success) return null;
  const row = columns.data;
  const read = draftContent.safeParse(row.content);
  if (!read.success) return null;
  const content = read.data;
  const every = { id: row.id, by: row.written_by };
  if (content.kind === 'recipe') return row.course === null ? null : { ...every, kind: 'recipe', content, course: row.course };
  if (row.kit === null || row.focus === null || row.check_in === null) return null;
  return { ...every, kind: 'workout', content, kit: row.kit, focus: row.focus, checkIn: row.check_in };
}

/** What an item is listed by before its title: a recipe its course; a workout its kit, then its length. */
const placeOf = (item: LibraryItem): readonly [number, number] =>
  item.kind === 'recipe' ? [COURSES.indexOf(item.course), 0] : [KITS.indexOf(item.kit), item.content.minutes];

function inOrder(one: LibraryItem, other: LibraryItem): number {
  const [group, length] = placeOf(one);
  const [otherGroup, otherLength] = placeOf(other);
  return group - otherGroup || length - otherLength || one.content.title.localeCompare(other.content.title, 'en');
}

export function createBookLibraryStore(db: Db): BookLibraryStore {
  return Object.freeze({
    all: async (): Promise<readonly LibraryItem[]> => {
      const result = await db.query(`SELECT ${COLUMNS} FROM book_library ORDER BY id`);
      const items = result.rows.flatMap((row) => itemOfRow(row) ?? []);
      return [...items].sort(inOrder);
    },
    one: async (id: string): Promise<LibraryItem | null> => {
      const result = await db.query(`SELECT ${COLUMNS} FROM book_library WHERE id = $1`, [id]);
      return result.rows[0] === undefined ? null : itemOfRow(result.rows[0]);
    },
    holds: async (content: Content, by: Writer): Promise<boolean> => {
      const result = await db.query('SELECT EXISTS (SELECT 1 FROM book_library WHERE written_by = $1 AND content = $2::jsonb) AS holds', [
        by,
        JSON.stringify(content),
      ]);
      return HoldsRow.parse(result.rows[0]).holds;
    },
  });
}
