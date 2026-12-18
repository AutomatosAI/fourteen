// The league routes' bodies, checked with zod (http/body.ts): the name by a group name's rule.

import { z } from 'zod';

import { groupNameSchema } from '../text/names.js';

export const createLeagueBody = z.strictObject({
  name: groupNameSchema,
  weeks: z.union([z.literal(4), z.literal(6), z.literal(8)]),
  starts: z.enum(['this_week', 'next_week']),
});
export type NewLeague = z.infer<typeof createLeagueBody>;

export const joinLeagueBody = z.strictObject({ code: z.string().max(64) });

export const leagueCountBody = z.strictObject({ on: z.boolean() });
