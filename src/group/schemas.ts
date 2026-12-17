// What the server answers about groups and invites (docs/api.md, Groups and Invites), parsed with
// zod at the boundary. Each schema keeps only what a screen shows: a person's product id is never
// read, and another member is named by the memberId made for this group.

import { z } from 'zod';

import { GoalSchema } from '../goal/schemas';
import { isInviteCode } from './invite-code';

/** A group holds up to 20 people (R10). */
export const GROUP_MOST = 20;

/** "owner" and "member" (docs/api.md names "owner"; the other role is read as a member). */
export const RoleSchema = z.enum(['owner', 'member']);
export type Role = z.infer<typeof RoleSchema>;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DaySchema = z.string().regex(DATE);

/** A target: its number, and whether the server proposes it (it follows the group as it grows). */
export const TargetSchema = z.object({
  value: z.number().int().nonnegative(),
  proposed: z.boolean(),
});
export type Target = z.infer<typeof TargetSchema>;

export const MemberSchema = z.object({
  memberId: z.string().min(1),
  displayName: z.string().min(1),
  role: RoleSchema,
  joinedAt: z.string(),
  you: z.boolean(),
});
export type Member = z.infer<typeof MemberSchema>;

/** The invite's link is shared as text, so only an https link is ever read. */
const HTTPS_LINK = z
  .string()
  .url()
  .refine((link) => link.startsWith('https://'), 'an invite link is https');

export const InviteSchema = z.object({
  code: z.string().refine(isInviteCode, 'an invite code'),
  link: HTTPS_LINK,
  expiresAt: z.string().datetime({ offset: true }),
});
export type Invite = z.infer<typeof InviteSchema>;

/** Where a season stands on the group's clock (docs/api.md, A season that starts any day). */
export const SeasonStateSchema = z.enum(['before', 'running', 'ended']);
export type SeasonState = z.infer<typeof SeasonStateSchema>;

export const SeasonSchema = z.object({
  /** null from a server older than seasons that start any day: the owner's season actions hide. */
  id: z.string().min(1).nullable().optional().catch(null),
  state: SeasonStateSchema.nullable().optional().catch(null),
  startsOn: DaySchema,
  endsOn: DaySchema,
  targets: z.object({ sessions: TargetSchema, dryDays: TargetSchema }),
  forfeit: z.string().nullable(),
  /** The warm-up the server runs until a season to come; absent (false) from an older server. */
  warmUp: z.boolean().optional().catch(false),
});
export type Season = z.infer<typeof SeasonSchema>;

/** A season's targets and forfeit: what Group settings' edit sheets change. */
export type SeasonTerms = Pick<Season, 'targets' | 'forfeit'>;

/** The season to come while the current one is running, with its own targets and forfeit (both
 * absent from an older server: then Group settings shows only its dates). */
export const NextSeasonSchema = z.object({
  id: z.string().min(1),
  startsOn: DaySchema,
  endsOn: DaySchema,
  targets: z
    .object({ sessions: TargetSchema, dryDays: TargetSchema })
    .nullable()
    .optional()
    .catch(null),
  forfeit: z.string().nullable().optional().catch(null),
});
export type NextSeason = z.infer<typeof NextSeasonSchema>;

/** How hard Auto teases the group in the round-up (docs/api.md, The banter level). */
export const BANTER_LEVELS = ['gentle', 'banter', 'merciless'] as const;
export const BanterSchema = z.enum(BANTER_LEVELS);
export type Banter = z.infer<typeof BanterSchema>;

export const GroupSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  timeZone: z.string().min(1),
  role: RoleSchema,
  /** A group starts at banter; an answer without one reads as that. */
  banter: BanterSchema.catch('banter'),
  season: SeasonSchema,
  /** The season to come while the current one is running; null (or absent) otherwise. */
  nextSeason: NextSeasonSchema.nullable().optional().catch(null),
  members: z.array(MemberSchema).max(GROUP_MOST),
  /** The owner's only: null when none is open, absent for a member. */
  invite: InviteSchema.nullable().optional(),
  /**
   * For the owner, the memberId of who becomes owner if they leave now; null when they are the only
   * member, and null for everyone else (docs/api.md, Leaving a group).
   */
  nextOwner: z.string().min(1).nullable().optional(),
  /**
   * What the group is saving towards this season (src/goal); null for none. Absent from a server
   * before goals, and then nothing of one is shown.
   */
  goal: GoalSchema.nullable().optional().catch(undefined),
});
export type Group = z.infer<typeof GroupSchema>;

/** `{ group }`: what starting, reading, changing and joining a group answer. */
export const GroupAnswerSchema = z.object({ group: GroupSchema });

/** What Join shows before the person joins: who is in (owner first) and the forfeit. */
export const InvitePreviewSchema = z.object({
  groupName: z.string().min(1),
  ownerName: z.string().min(1),
  memberNames: z.array(z.string().min(1)).max(GROUP_MOST),
  people: z.number().int().nonnegative(),
  full: z.boolean(),
  forfeit: z.string().nullable(),
  /** The season to come while the current one runs (a warm-up's January); absent from an older server. */
  nextSeason: z
    .object({ startsOn: DaySchema, endsOn: DaySchema, forfeit: z.string().nullable() })
    .nullable()
    .optional()
    .catch(null),
});
export type InvitePreview = z.infer<typeof InvitePreviewSchema>;
