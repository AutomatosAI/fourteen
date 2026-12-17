// The kinds of a big night (PRD-004 US-403; docs/api.md, Big nights): a fixed list, so no typed word
// about one goes anywhere. A kind this version does not know, on a line or on Today, reads as
// "something else": the night is still there. Pure.

import { z } from 'zod';

export const BIG_NIGHT_KINDS = [
  'night_out',
  'work_do',
  'wedding',
  'stag_or_hen',
  'match',
  'birthday',
  'other',
] as const;

export const BigNightKindSchema = z.enum(BIG_NIGHT_KINDS);
export type BigNightKind = z.infer<typeof BigNightKindSchema>;

/** The kind as the server sends it. */
export const SentKindSchema = BigNightKindSchema.catch('other');
