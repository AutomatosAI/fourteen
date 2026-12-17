// What the week's dinners card says (DinnersCard.tsx), pure: the dinners by day when some are kept
// ("Tue: Chicken and chickpea tray bake"), and one line above all: Chef writing, a draft to read, or
// how to start. A week not read yet, or that did not load, is still a way in.

import type { Drafted } from './drafts';
import type { PlannerState } from './planner';
import type { KeptDinners } from './schemas';
import { DINNERS_COPY } from './strings';
import { shortNightName } from './week';

export type CardInput = Readonly<{
  week: string;
  planner: PlannerState;
  draft: Drafted | null;
  kept: KeptDinners | undefined;
}>;

export type CardWords = Readonly<{
  /** Chef writing, a draft to read, or what planning gives; null when the nights say it all. */
  line: string | null;
  nights: readonly Readonly<{ key: string; words: string }>[];
  /** What the card's one tap does. */
  action: string;
}>;

function lineOf({ week, planner, draft, kept }: CardInput): string | null {
  if (planner.asking?.week === week) return DINNERS_COPY.entryWriting;
  if (draft !== null) return DINNERS_COPY.entryReady;
  return kept?.kind === 'kept' ? null : DINNERS_COPY.entryLine;
}

export function cardWords(input: CardInput): CardWords {
  const { week, kept, draft } = input;
  const dinners = kept?.kind === 'kept' ? kept.content.nights : [];
  return {
    line: lineOf(input),
    nights: dinners.map(({ day, recipe }) => ({
      key: day,
      words: DINNERS_COPY.cardLine(shortNightName(week, day), recipe.title),
    })),
    action:
      dinners.length > 0 || draft !== null || input.planner.asking?.week === week
        ? DINNERS_COPY.open
        : DINNERS_COPY.entry,
  };
}

/** The row on Recipes: Chef writing, a draft to read, this week's nights, or what planning gives. */
export function entrySummary(
  input: Readonly<{ writing: boolean; ready: boolean; kept: KeptDinners | undefined }>,
): string {
  if (input.writing) return DINNERS_COPY.entryWriting;
  if (input.ready) return DINNERS_COPY.entryReady;
  return input.kept?.kind === 'kept'
    ? DINNERS_COPY.entryKept(input.kept.content.nights.length)
    : DINNERS_COPY.entryLine;
}
