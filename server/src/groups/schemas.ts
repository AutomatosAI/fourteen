// The request bodies of the group routes, checked with zod. Every object is strict: a field the
// contract does not name is refused (400 invalid_request), so nothing unexpected, a weight least of
// all (PRD-001 D11), is ever taken in. The group's name and the forfeit follow text/names.ts.

import { z } from 'zod';

import { banterSchema } from '../chat/banter.js';
import { forfeitSchema, groupNameSchema } from '../text/names.js';
import { isSeasonLength, TARGET_MAX } from './season.js';

const TIME_ZONE_SHAPE = /^[A-Za-z][A-Za-z0-9_+/-]{0,63}$/;

/** The zone's canonical IANA name (Intl's), or null when it is not one. */
export function canonicalTimeZone(value: string): string | null {
  if (!TIME_ZONE_SHAPE.test(value)) return null;
  try {
    const resolved = new Intl.DateTimeFormat('en-US', { timeZone: value }).resolvedOptions().timeZone;
    return TIME_ZONE_SHAPE.test(resolved) ? resolved : null;
  } catch {
    return null; // Intl does not know the zone
  }
}

const timeZoneSchema = z
  .string()
  .transform((value) => canonicalTimeZone(value))
  .refine((value): value is string => value !== null);

/** A target: the owner's whole number, or null for the proposed one. */
const targetSchema = z.number().int().min(1).max(TARGET_MAX).nullable();

const seasonSchema = z
  .strictObject({ startsOn: z.string(), endsOn: z.string() })
  .refine((season) => isSeasonLength(season.startsOn, season.endsOn));

export const createGroupBody = z.strictObject({
  name: groupNameSchema,
  timeZone: timeZoneSchema,
  season: seasonSchema,
  targets: z.strictObject({ sessions: targetSchema, dryDays: targetSchema }),
  forfeit: forfeitSchema,
});

export type CreateGroup = z.infer<typeof createGroupBody>;

/** PATCH /v1/groups/current. `seasonId` names the season the targets and forfeit change (the
 * current one when left out); its shape is checked with the group's seasons (404 when none). */
export const patchGroupBody = z.strictObject({
  seasonId: z.string().min(1).max(64).optional(),
  name: groupNameSchema.optional(),
  targets: z.strictObject({ sessions: targetSchema.optional(), dryDays: targetSchema.optional() }).optional(),
  forfeit: forfeitSchema.optional(),
  banter: banterSchema.optional(),
});

export type PatchGroup = z.infer<typeof patchGroupBody>;

const DATE_SHAPE = /^\d{4}-\d{2}-\d{2}$/;
const seasonDate = z.string().regex(DATE_SHAPE);

/** PUT /v1/groups/current/seasons/{id}/dates: real dates, the end after the start, at most 92 days. */
export const seasonDatesBody = z
  .strictObject({ startsOn: seasonDate, endsOn: seasonDate })
  .refine((season) => isSeasonLength(season.startsOn, season.endsOn));

export type SeasonDatesBody = z.infer<typeof seasonDatesBody>;

/** POST /v1/groups/current/seasons: the dates as above, the two targets and the forfeit. */
export const newSeasonBody = z
  .strictObject({
    startsOn: seasonDate,
    endsOn: seasonDate,
    targets: z.strictObject({ sessions: targetSchema, dryDays: targetSchema }),
    forfeit: forfeitSchema,
  })
  .refine((season) => isSeasonLength(season.startsOn, season.endsOn));

export type NewSeasonBody = z.infer<typeof newSeasonBody>;
