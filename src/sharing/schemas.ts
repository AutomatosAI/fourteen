// The person's sharing switches (docs/api.md GET /v1/me/sharing), parsed with zod at the boundary:
// kept on their membership of the current group, all on when they join.

import { z } from 'zod';

export const SharingSchema = z.object({
  checkIns: z.boolean(),
  dryDays: z.boolean(),
  tellOnCheckIn: z.boolean(),
});
export type Sharing = z.infer<typeof SharingSchema>;

export const SHARING_FIRST: Sharing = Object.freeze({
  checkIns: true,
  dryDays: true,
  tellOnCheckIn: true,
});
