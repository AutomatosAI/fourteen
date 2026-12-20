// The lookup's answer (docs/api.md, Pictures of the moves), read with zod. The words come from
// outside: they are drawn as text and nothing in them is ever opened. A picture or steps with no
// whole credit (who made it, its licence and the licence's address) is left out, never shown bare;
// steps are screened as a coach's words are before anything holds them
// (src/book/screen-content.ts), and one line held back takes the whole list with it. A move with
// neither left is not in the answer, unless the moves library has it (PRD-006: `library`, the
// library's number for the move, which its name on a workout's page opens).

import { z } from 'zod';

import { screenedLine } from '../book/screen-content';

export const CreditSchema = z.object({
  author: z.string().min(1).max(300),
  licence: z.string().min(1).max(60),
  licenceUrl: z.string().min(1).max(300),
});
export type Credit = z.infer<typeof CreditSchema>;

const PictureSchema = z.object({
  id: z.string().min(1).max(100),
  width: z.number().int().positive().max(4096),
  height: z.number().int().positive().max(4096),
});

const MoveSchema = z.object({
  name: z.string().min(1).max(200),
  picture: PictureSchema.nullable().catch(null),
  steps: z.array(z.string().min(1).max(1000)).min(1).max(20).nullable().catch(null),
  credit: z.object({
    picture: CreditSchema.nullable().catch(null),
    steps: CreditSchema.nullable().catch(null),
    source: z.string().min(1).max(300),
  }),
  /** The moves library's move the name means; an older server sends none. */
  library: z.number().int().positive().max(2_147_483_647).nullable().optional().catch(null),
});

export type MovePicture = z.infer<typeof PictureSchema> & Readonly<{ credit: Credit }>;
export type MoveSteps = Readonly<{ lines: readonly string[]; credit: Credit }>;
/** What the app shows for a move: a picture, steps, or both, each with its credit, and the moves
 * library's move it opens, if any. */
export type MoveHelp = Readonly<{
  name: string;
  source: string;
  picture: MovePicture | null;
  steps: MoveSteps | null;
  library: number | null;
}>;

function screened(lines: readonly string[]): readonly string[] | null {
  const shown = lines.map(screenedLine).filter((line): line is string => line !== null);
  return shown.length === lines.length ? shown : null;
}

type ReadMove = z.infer<typeof MoveSchema>;

function stepsOf({ steps, credit }: ReadMove): MoveSteps | null {
  const lines = steps === null || credit.steps === null ? null : screened(steps);
  return lines === null || credit.steps === null ? null : { lines, credit: credit.steps };
}

/** One move, or null when nothing of it may be shown. */
export function moveHelpOf(value: unknown): MoveHelp | null {
  const read = MoveSchema.safeParse(value);
  if (!read.success) return null;
  const { name, credit } = read.data;
  const picture =
    read.data.picture === null || credit.picture === null
      ? null
      : { ...read.data.picture, credit: credit.picture };
  const steps = stepsOf(read.data);
  const library = read.data.library ?? null;
  return picture === null && steps === null && library === null
    ? null
    : { name, source: credit.source, picture, steps, library };
}

/** As many moves as one workout holds (3 parts of 12). */
export const MOVES_MOST = 36;

export const LookupSchema = z.object({
  moves: z
    .array(z.unknown())
    .max(MOVES_MOST)
    .transform((moves) => moves.map(moveHelpOf).filter((move): move is MoveHelp => move !== null)),
});
