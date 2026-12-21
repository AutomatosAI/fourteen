// The moves library's answers (docs/api.md, The moves library), read with zod. The words are wger's,
// from outside: drawn as text, nothing in them opened. A name, a muscle or a kind of kit the safety
// screen holds back is left out (src/book/screen-content.ts), and a move whose name is held back is
// not in the list. One move's picture and steps are read as a workout's are (src/moves/schemas.ts,
// moveHelpOf): never shown without their whole credit, the steps screened before anything holds them.

import { z } from 'zod';

import { screenedLine } from '../book/screen-content';
import { CreditSchema, moveHelpOf, type Credit, type MoveHelp } from '../moves/schemas';
import { MOVE_ID_MOST } from './paths';

/** The most moves a page of the search holds (the server sends 40). */
export const PAGE_MOST = 100;
/** The most muscles, or kinds of kit, there are to filter by. */
export const FILTERS_MOST = 100;
/** The most muscles, or kinds of kit, one move keeps. */
export const LABELS_MOST = 12;

const Id = z.number().int().positive().max(MOVE_ID_MOST);
const Name = z.string().min(1).max(100);
const Label = z.string().min(1).max(60);

/** The labels that may be shown, each once; anything unreadable is none. */
const labelsOf = (most: number) =>
  z
    .array(z.unknown())
    .max(most)
    .catch([])
    .transform((values) => {
      const read = values.flatMap((value) => {
        const label = Label.safeParse(value);
        const shown = label.success ? screenedLine(label.data) : null;
        return shown === null ? [] : [shown];
      });
      return [...new Set(read)];
    });

const SummarySchema = z.object({
  id: Id,
  name: Name,
  muscles: labelsOf(LABELS_MOST),
  kit: labelsOf(LABELS_MOST),
  picture: z.boolean().catch(false),
});
export type LibrarySummary = z.infer<typeof SummarySchema>;

function summaryOf(value: unknown): LibrarySummary | null {
  const read = SummarySchema.safeParse(value);
  const name = read.success ? screenedLine(read.data.name) : null;
  return read.success && name !== null ? { ...read.data, name } : null;
}

const isSome = <T>(value: T | null): value is T => value !== null;

export const SearchAnswerSchema = z.object({
  moves: z
    .array(z.unknown())
    .max(PAGE_MOST)
    .transform((moves) => moves.map(summaryOf).filter(isSome)),
  next: z.number().int().min(0).nullable().catch(null),
});
export type SearchAnswer = z.infer<typeof SearchAnswerSchema>;

export const FiltersSchema = z.object({
  muscles: labelsOf(FILTERS_MOST),
  kit: labelsOf(FILTERS_MOST),
});
export type Filters = z.infer<typeof FiltersSchema>;

const MoveSchema = z.object({
  id: Id,
  name: Name,
  muscles: labelsOf(LABELS_MOST),
  also: labelsOf(LABELS_MOST),
  kit: labelsOf(LABELS_MOST),
  picture: z.unknown(),
  steps: z.unknown(),
  credit: z.object({
    picture: z.unknown(),
    words: CreditSchema,
    source: z.string().min(1).max(300),
  }),
});

/** One move of the library as its page shows it. */
export type LibraryMove = Readonly<{
  id: number;
  name: string;
  muscles: readonly string[];
  also: readonly string[];
  kit: readonly string[];
  /** Its picture and steps, each with its credit, as a workout's move has them. */
  help: MoveHelp;
  /** The credit of its name and its words. */
  words: Credit;
  source: string;
}>;

/** One move, or null when it may not be shown: no whole credit for its words, or a name held back. */
export function libraryMoveOf(value: unknown): LibraryMove | null {
  const read = MoveSchema.safeParse(value);
  const name = read.success ? screenedLine(read.data.name) : null;
  if (!read.success || name === null) return null;
  const { id, muscles, also, kit, picture, steps, credit } = read.data;
  const help = moveHelpOf({
    name,
    picture,
    steps,
    credit: { picture: credit.picture, steps: credit.words, source: credit.source },
    library: id,
  });
  if (help === null) return null;
  return { id, name, muscles, also, kit, help, words: credit.words, source: credit.source };
}

export const MoveAnswerSchema = z.object({ move: z.unknown().transform(libraryMoveOf) });
