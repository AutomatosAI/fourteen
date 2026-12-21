// What the moves library's routes read from what this server keeps (library/store.ts writes it):
// a search, the muscles and kit to filter by, one move, a picture's shape, and the moves a set of
// names or numbers can mean. Every row read is checked with zod; every statement is parameterised,
// and a search's words are matched as text, never as a pattern (`likeOf`).

import { z } from 'zod';

import type { Db } from '../people/db.js';
import { licenceAddressOf } from '../moves/licences.js';
import type { Credited } from '../moves/wger.js';
import type { LibraryPicture } from './read.js';

/** The most muscles or kinds of kit offered to filter by. */
export const FILTERS_MAX = 100;

export type Search = Readonly<{
  /** Words in the name, as a move's name is looked up (moves/list.ts, `moveKeyOf`); null for any. */
  words: string | null;
  muscle: string | null;
  kit: string | null;
  from: number;
  take: number;
}>;
export type LibrarySummary = Readonly<{ id: number; name: string; muscles: readonly string[]; kit: readonly string[]; picture: boolean }>;
export type Found = Readonly<{ moves: readonly LibrarySummary[]; more: boolean }>;
export type Filters = Readonly<{ muscles: readonly string[]; kit: readonly string[] }>;
export type KeptLibraryMove = Omit<LibrarySummary, 'picture'> &
  Readonly<{ also: readonly string[]; words: Credited; steps: readonly string[] | null; picture: LibraryPicture | null; source: string }>;
export type PictureShape = Readonly<{ id: string; width: number; height: number }>;
/** A move a name or a number can mean: its number, its name's key, and whether it has a picture. Only
 * a move whose words are under a licence still used is one (the move's own route would answer 404). */
export type Named = Readonly<{ id: number; key: string; picture: boolean; source: string }>;

export interface LibraryReads {
  search(ask: Search): Promise<Found>;
  filters(): Promise<Filters>;
  one(id: number): Promise<KeptLibraryMove | null>;
  /** The kept picture's shape, by wger's uuid for it; null when it is not kept yet. */
  pictureShape(picture: string): Promise<PictureShape | null>;
  /** The moves whose name's key is one of `keys`, or whose number is one of `ids`. */
  named(keys: readonly string[], ids: readonly number[]): Promise<readonly Named[]>;
}

const Labels = z.array(z.string());
const SummaryRow = z.object({
  wger_exercise: z.number().int(),
  name: z.string().min(1),
  muscles: Labels,
  kit: Labels,
  has_picture: z.boolean(),
});
const MoveRow = SummaryRow.extend({
  also: Labels,
  words_author: z.string().min(1),
  words_licence: z.string().min(1),
  steps: z.array(z.string()).min(1).nullable(),
  picture: z.string().nullable(),
  picture_address: z.string().nullable(),
  picture_author: z.string().nullable(),
  picture_licence: z.string().nullable(),
  source: z.string(),
});
const ShapeRow = z.object({ id: z.string(), width: z.number().int(), height: z.number().int() });
const NamedRow = z.object({
  wger_exercise: z.number().int(),
  name_key: z.string(),
  has_picture: z.boolean(),
  source: z.string(),
  words_licence: z.string(),
});
const LabelRow = z.object({ label: z.string() });

/** The words as a LIKE pattern that matches them anywhere in a name, and nothing else. */
export const likeOf = (words: string): string => `%${words.replace(/[\\%_]/gu, (one) => `\\${one}`)}%`;

const summaryOf = (row: z.output<typeof SummaryRow>): LibrarySummary => ({
  id: row.wger_exercise,
  name: row.name,
  muscles: row.muscles,
  kit: row.kit,
  picture: row.has_picture,
});

const SUMMARY = 'wger_exercise, name, muscles, kit, picture IS NOT NULL AS has_picture';

async function search(db: Db, { words, muscle, kit, from, take }: Search): Promise<Found> {
  const result = await db.query(
    `SELECT ${SUMMARY} FROM library_moves
      WHERE ($1::text IS NULL OR name_key LIKE $1 ESCAPE '\\')
        AND ($2::text IS NULL OR $2 = ANY(muscles) OR $2 = ANY(also))
        AND ($3::text IS NULL OR $3 = ANY(kit))
      ORDER BY name_key, wger_exercise
      LIMIT $4 OFFSET $5`,
    [words === null ? null : likeOf(words), muscle, kit, take + 1, from],
  );
  const rows = result.rows.map((row) => summaryOf(SummaryRow.parse(row)));
  return { moves: rows.slice(0, take), more: rows.length > take };
}

async function labels(db: Db, column: 'muscles || also' | 'kit'): Promise<readonly string[]> {
  const result = await db.query(
    `SELECT DISTINCT label FROM (SELECT unnest(${column}) AS label FROM library_moves) AS each ORDER BY label LIMIT $1`,
    [FILTERS_MAX],
  );
  return result.rows.map((row) => LabelRow.parse(row).label);
}

function pictureOf(row: z.output<typeof MoveRow>): LibraryPicture | null {
  const { picture: uuid, picture_address: address, picture_author: author, picture_licence: licence } = row;
  return uuid === null || address === null || author === null || licence === null ? null : { uuid, address, author, licence };
}

async function one(db: Db, id: number): Promise<KeptLibraryMove | null> {
  const result = await db.query(
    `SELECT ${SUMMARY}, also, words_author, words_licence, steps, picture, picture_address, picture_author, picture_licence, source
       FROM library_moves WHERE wger_exercise = $1`,
    [id],
  );
  const [found] = result.rows;
  if (found === undefined) return null;
  const row = MoveRow.parse(found);
  return {
    id: row.wger_exercise,
    name: row.name,
    muscles: row.muscles,
    kit: row.kit,
    also: row.also,
    words: { author: row.words_author, licence: row.words_licence },
    steps: row.steps,
    picture: pictureOf(row),
    source: row.source,
  };
}

async function named(db: Db, keys: readonly string[], ids: readonly number[]): Promise<readonly Named[]> {
  if (keys.length === 0 && ids.length === 0) return [];
  const result = await db.query(
    `SELECT wger_exercise, name_key, picture IS NOT NULL AS has_picture, source, words_licence FROM library_moves
      WHERE name_key = ANY($1::text[]) OR wger_exercise = ANY($2::int[])`,
    [[...keys], [...ids]],
  );
  return result.rows
    .map((row) => NamedRow.parse(row))
    .filter((read) => licenceAddressOf(read.words_licence) !== null)
    .map((read) => ({ id: read.wger_exercise, key: read.name_key, picture: read.has_picture, source: read.source }));
}

export function createLibraryReads(db: Db): LibraryReads {
  return Object.freeze({
    search: (ask: Search) => search(db, ask),
    filters: async () => ({ muscles: await labels(db, 'muscles || also'), kit: await labels(db, 'kit') }),
    one: (id: number) => one(db, id),
    pictureShape: async (picture: string) => {
      const result = await db.query('SELECT id, width, height FROM library_pictures WHERE picture = $1', [picture]);
      const [row] = result.rows;
      return row === undefined ? null : ShapeRow.parse(row);
    },
    named: (keys: readonly string[], ids: readonly number[]) => named(db, keys, ids),
  });
}
