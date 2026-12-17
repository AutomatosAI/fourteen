// What the person asks Chef for (PRD-004 US-404; docs/api.md POST /v1/dinners/drafts): how many
// nights, how many it serves, the most minutes a dinner takes, what is in already, what to avoid
// and whether to use leftovers. Both lines are tidied, held to the book's limits and screened
// before they are sent, by the one function every ask to Chef goes through (src/book/ask.ts
// askLineOf: checkBeforeSend); an empty one is sent as null. Pure.

import { z } from 'zod';

import {
  askLineOf,
  isAskProblem,
  LINE_MOST,
  RECIPE_MINUTES,
  SERVES_FEWEST,
  SERVES_MOST,
  type Prepared,
} from '../book/ask';

export const NIGHT_COUNTS = [3, 4, 5, 6, 7] as const;

/** The choices, as the form holds them and as they are kept beside a draft, to ask again with. */
export const ChoicesSchema = z.object({
  nights: z.union([z.literal(3), z.literal(4), z.literal(5), z.literal(6), z.literal(7)]),
  serves: z.number().int().min(SERVES_FEWEST).max(SERVES_MOST),
  minutes: z.union([z.literal(15), z.literal(30), z.literal(45), z.literal(60)]),
  have: z.string(),
  avoid: z.string(),
  leftovers: z.boolean(),
});
export type DinnerChoices = Readonly<z.infer<typeof ChoicesSchema>>;

export const FIRST_DINNERS: DinnerChoices = Object.freeze({
  nights: 5,
  serves: 2,
  minutes: 30,
  have: '',
  avoid: '',
  leftovers: true,
});

export type DinnersAsk = Readonly<{
  week: string;
  nights: (typeof NIGHT_COUNTS)[number];
  serves: number;
  minutes: (typeof RECIPE_MINUTES)[number];
  have: string | null;
  avoid: string | null;
  leftovers: boolean;
}>;

export function prepareDinnersAsk(week: string, choices: DinnerChoices): Prepared<DinnersAsk> {
  const have = askLineOf(choices.have, LINE_MOST);
  if (isAskProblem(have)) return { ok: false, problem: have };
  const avoid = askLineOf(choices.avoid, LINE_MOST);
  if (isAskProblem(avoid)) return { ok: false, problem: avoid };
  const { nights, serves, minutes, leftovers } = choices;
  return { ok: true, ask: { week, nights, serves, minutes, have, avoid, leftovers } };
}
