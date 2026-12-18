// The group's goal as the server holds it (docs/api.md, The group's goal), parsed with zod: what
// the group is saving towards, its money sign, a figure to reach or none, and the total with how
// many add to it. Whose figure is what is in no answer. Pure.

import { z } from 'zod';

import { CurrencySchema } from '../drinks/drinks';

/** A title is 1 to 40 characters on one line. */
export const TITLE_MOST = 40;
/** A figure to reach, and one person's figure, at most. */
export const FIGURE_MOST = 100_000;
/** A title as other people's words are read (src/group/member-ref.ts). */
const TITLE_READ_MOST = 200;

export const GoalSchema = z.object({
  title: z.string().min(1).max(TITLE_READ_MOST),
  currency: CurrencySchema,
  target: z.number().int().positive().nullable(),
  total: z.number().int().nonnegative(),
  adding: z.number().int().nonnegative(),
});
export type Goal = z.infer<typeof GoalSchema>;

export const GoalAnswerSchema = z.object({ goal: GoalSchema });
export const ShareAnswerSchema = z.object({ amount: z.number().int().min(0).max(FIGURE_MOST) });
