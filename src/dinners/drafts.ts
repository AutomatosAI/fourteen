// Chef's dinners the person has not decided on (PRD-004 US-404), kept on this phone until they keep
// them, ask again or put them away: a draft takes minutes and counts towards the day's turns, so
// leaving the screen or closing the app never loses one. One a week (this week's and the next
// one's), with what was asked for, so "Ask again" starts from it. One entry in the encrypted store,
// holding whose it is; leaving empties the store (src/session/leave.ts). Only screened words are
// kept, and they are screened again as they are read. A draft whose week has gone is dropped. Never
// in the query cache or a log line. Pure.

import { z } from 'zod';

import { ChoicesSchema } from './ask';
import { DinnersSchema, screenedDinners } from './content';
import { isMonday, weeksFrom } from './week';

export const DRAFTS_STORAGE_KEY = 'fourteen.dinners.drafts';

const DraftedSchema = z.object({
  week: z.string().refine(isMonday),
  content: DinnersSchema,
  replyId: z.string().nullable(),
  choices: ChoicesSchema,
});
export type Drafted = Readonly<z.infer<typeof DraftedSchema>>;

export const DraftsSchema = z
  .object({ owner: z.string().min(1), drafts: z.array(DraftedSchema) })
  .transform(({ owner, drafts }) => ({
    owner,
    drafts: drafts.filter((draft) => screenedDinners(draft.content) !== null),
  }))
  .nullable();
export type Drafts = z.infer<typeof DraftsSchema>;

/** The person's draft for the week, or null: none, or someone else's. */
export function draftFor(drafts: Drafts, owner: string | null, week: string): Drafted | null {
  if (drafts === null || owner === null || drafts.owner !== owner) return null;
  return drafts.drafts.find((draft) => draft.week === week) ?? null;
}

function othersOf(drafts: Drafts, owner: string, week: string): readonly Drafted[] {
  return drafts?.owner === owner ? drafts.drafts.filter((draft) => draft.week !== week) : [];
}

/** The draft kept in place of any for its week; those of the weeks before today's go. */
export function withDraft(drafts: Drafts, owner: string, draft: Drafted, today: string): Drafts {
  const { current } = weeksFrom(today);
  const others = othersOf(drafts, owner, draft.week).filter((each) => each.week >= current);
  return { owner, drafts: [...others, draft] };
}

/** The week's draft decided on: kept, or put away. */
export function withoutDraft(drafts: Drafts, owner: string, week: string): Drafts {
  return { owner, drafts: [...othersOf(drafts, owner, week)] };
}
