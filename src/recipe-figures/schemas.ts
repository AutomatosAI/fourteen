// The figure's answer (docs/api.md, A recipe's figure), read with zod: whole numbers in a range a
// portion can be, or null. Anything else is an invalid_response, so no line is drawn. Pure.

import { z } from 'zod';

/** A portion is never near these: a value past them is a broken answer, not a figure. */
const KCAL_MOST = 20_000;
const PROTEIN_MOST = 2_000;

export const FigureSchema = z.object({
  kcal: z.number().int().min(0).max(KCAL_MOST),
  protein: z.number().int().min(0).max(PROTEIN_MOST),
});
export type Figure = z.infer<typeof FigureSchema>;

export const FigureAnswerSchema = z.object({ figure: FigureSchema.nullable() });
