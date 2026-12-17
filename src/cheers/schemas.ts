// Cheers on an event line (PRD-002 US-207, docs/api.md): a line that takes cheers carries
// `"cheers": { "count", "you", "by": [member] }`. A broken one reads as none, never the whole line.

import { z } from 'zod';

import { MemberRefSchema } from '../group/member-ref';

/** A group holds at most 20 (the chat's own bound on people). */
const CHEERERS_MOST = 20;

export const CheersSchema = z.object({
  count: z.number().int().nonnegative(),
  you: z.boolean(),
  by: z.array(MemberRefSchema).max(CHEERERS_MOST).catch([]),
});
export type Cheers = z.infer<typeof CheersSchema>;

/** The event lines a friend may be cheered on for (US-207; PRD-004's week planned and big night). */
export const CHEERED_TYPES = [
  'check_in',
  'challenge_done',
  'plan',
  'book',
  'week_planned',
  'big_night',
] as const;
