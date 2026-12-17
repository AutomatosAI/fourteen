// The person's sharing switches (docs/api.md GET /v1/me/sharing), parsed with zod at the boundary:
// kept on their membership of the current group, all on when they join. Two fields came later and
// are read only when the server names them: `steppedBack` (Step back, US-302: undefined from a
// server before it, which offers no Step back) and `weight` (what the person shares of their weight
// in this group, US-303: the figure the board counts, or null; never sent back in a PUT). `steps`
// and `distance` (whether the person shares that week's total with the group, src/activity-share)
// are read the same way: undefined from a server before them, never sent back in a PUT. So are
// `league` ("Count me in", src/league) and `goal` (the money kept is in the group's total, src/goal).

import { z } from 'zod';

/** The most a shared percent may be, either way (docs/api.md, Share as percent). */
export const PERCENT_MOST = 30;

export const SharedWeightSchema = z.object({
  counts: z.number().min(-PERCENT_MOST).max(PERCENT_MOST),
});
export type SharedWeight = z.infer<typeof SharedWeightSchema>;

export const SharingSchema = z.object({
  checkIns: z.boolean(),
  dryDays: z.boolean(),
  tellOnCheckIn: z.boolean(),
  steppedBack: z.boolean().optional().catch(undefined),
  weight: SharedWeightSchema.nullable().optional().catch(undefined),
  steps: z.boolean().optional().catch(undefined),
  distance: z.boolean().optional().catch(undefined),
  /** Tell the group when I start a workout (PRD-004 US-413): undefined from a server before it. */
  tellOnStart: z.boolean().optional().catch(undefined),
  league: z.boolean().optional().catch(undefined),
  goal: z.boolean().optional().catch(undefined),
});
export type Sharing = z.infer<typeof SharingSchema>;

export const SHARING_FIRST: Sharing = Object.freeze({
  checkIns: true,
  dryDays: true,
  tellOnCheckIn: true,
});

/** What a PUT carries: the three switches, and Step back when the server named it. Never weight, steps, distance, the league or the goal. */
export function sharingBody(sharing: Sharing): Readonly<Record<string, boolean>> {
  const { checkIns, dryDays, tellOnCheckIn, steppedBack } = sharing;
  const switches = { checkIns, dryDays, tellOnCheckIn };
  return steppedBack === undefined ? switches : { ...switches, steppedBack };
}

/** The PUT that changes "Tell the group when I start a workout": it goes in no other, so a stale
 * copy of the switches never turns it on or off (left out, it stays as it is: docs/api.md). */
export function tellOnStartBody(sharing: Sharing, on: boolean): Readonly<Record<string, boolean>> {
  return { ...sharingBody(sharing), tellOnStart: on };
}

/**
 * The two switches as the group meets them: while the person has stepped back, the group sees them
 * exactly as with both off (docs/api.md, Step back), so every preview and label reads them so.
 */
export function seenSwitches(sharing: Sharing): Sharing {
  return sharing.steppedBack === true ? { ...sharing, checkIns: false, dryDays: false } : sharing;
}
