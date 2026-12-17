// The dinners' answers (docs/api.md, Chef's dinners), read with zod and screened as they are parsed
// (content.ts screenedDinners), so no unscreened word of Chef's is held past this file, in memory,
// in the persisted cache or in the draft the phone keeps.

import { z } from 'zod';

import { DinnersSchema, screenedDinners, type Dinners } from './content';

/** Chef's, when the server has the receipt for these same dinners; else no author is kept. */
const BySchema = z.enum(['chef']).nullable().catch(null);

/** The dinners kept for a week: none, held back by the gate (no word of them kept), or whole. */
export type KeptDinners =
  | Readonly<{ kind: 'none' }>
  | Readonly<{ kind: 'held' }>
  | Readonly<{ kind: 'kept'; content: Dinners; by: 'chef' | null }>;

export const NO_DINNERS: KeptDinners = Object.freeze({ kind: 'none' });
const HELD = Object.freeze({ kind: 'held' }) as KeptDinners;

/** `200 { content, by }` of GET and PUT. */
export const KeptDinnersSchema = z
  .object({ content: DinnersSchema, by: BySchema })
  .transform(({ content, by }): KeptDinners => {
    const screened = screenedDinners(content);
    return screened === null ? HELD : { kind: 'kept', content: screened, by };
  });

const DraftAnswerSchema = z.object({
  draft: DinnersSchema,
  /** Chef's answer by its id, for a report; null when Automatos named none. */
  replyId: z.string().min(1).max(200).nullable().catch(null),
});

/** A draft read: whole, held back by the gate, or not whole (never shown). */
export type DinnersRead =
  | Readonly<{ kind: 'draft'; content: Dinners; replyId: string | null }>
  | Readonly<{ kind: 'held' }>
  | Readonly<{ kind: 'unreadable' }>;

export function dinnersReadOf(value: unknown): DinnersRead {
  const read = DraftAnswerSchema.safeParse(value);
  if (!read.success) return { kind: 'unreadable' };
  const content = screenedDinners(read.data.draft);
  return content === null
    ? { kind: 'held' }
    : { kind: 'draft', content, replyId: read.data.replyId };
}
