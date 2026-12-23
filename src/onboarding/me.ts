// The person for this session (docs/api.md GET /v1/me): their name, their consent, their groups and
// their targets, and what the server offers (Chef reading a photo), parsed with zod. The onboarding gate decides every step from it (gate.ts), so it is the first
// call the app makes once signed in, and with POST /v1/consent the only one before the person
// agrees. The person's product id is in the answer and is never read.

import { z } from 'zod';

import type { ApiClient } from '../api/client';
import { routes } from '../api/routes';
import { RosterSchema } from '../coaches/roster';
import { RoleSchema } from '../group/schemas';
import { TargetsSchema } from '../targets/targets';
import { OfferSchema } from '../way-out/offer';

const NO_CAPABILITIES = Object.freeze({
  chefPhotos: false,
  coaches: RosterSchema.parse(undefined),
});

const CapabilitiesSchema = z
  .object({
    chefPhotos: z.boolean().catch(false),
    /** The coaches the server has (PRD-003 US-304); a server before the field: the first three. */
    coaches: RosterSchema,
  })
  .catch(NO_CAPABILITIES);

/** One of the person's groups as GET /v1/me lists it; `mark` changes when its chat does. */
export const MeGroupSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  /** A role this build does not know has a member's powers, the least; the group stays listed. */
  role: RoleSchema.catch('member'),
  mark: z.string().nullable().optional().catch(null),
});

export const MeSchema = z.object({
  displayName: z.string().min(1).nullable(),
  consent: z.object({
    agreed: z.boolean(),
    /** The wording the person agreed to; null when they have agreed to none. */
    version: z.string().nullable(),
    /** The server's current wording. */
    current: z.string().min(1),
    /** Agreed to the wording with photos ("2027-02", US-209); false from a server before photos. */
    photos: z.boolean().catch(false),
    /**
     * Agreed to the wording that names the weight percent and the week's averages ("2027-03",
     * PRD-003 section 8); undefined from a server before it, which offers neither switch.
     */
    health: z.boolean().optional().catch(undefined),
    /**
     * Agreed to the wording that names steps and distance shared with a group ("2027-04");
     * undefined from a server before it, which offers neither switch.
     */
    activity: z.boolean().optional().catch(undefined),
    /**
     * Agreed to the wording that names the week ahead ("2027-05", PRD-004 section 9); undefined
     * from a server before it, which has none of what it names.
     */
    more: z.boolean().optional().catch(undefined),
    /**
     * Agreed to the wording that names training together and a group's dinners ("2027-06", PRD-009
     * section 9); undefined from a server before it, which has neither.
     */
    shared: z.boolean().optional().catch(undefined),
  }),
  group: z.object({ id: z.string().min(1), name: z.string().min(1), role: RoleSchema }).nullable(),
  /**
   * Every group of the person's, the one joined first first (US-301). Absent from a server before
   * several groups: the app then reads `group` as the one group, and names no group on any call
   * (src/group/on-screen.ts). A list that does not parse fails the read, as a broken `group` does,
   * and is never read as "in no other group": that would clear those groups off the phone
   * (src/leaving/use-no-longer-in.ts).
   */
  groups: z.array(MeGroupSchema).optional(),
  /** The person's targets in their group; null until set, or while in no group. */
  targets: TargetsSchema.nullable(),
  /** What the server offers beyond the base (US-209): absent from a server before photos = off. */
  capabilities: CapabilitiesSchema,
  /**
   * Whether the person is in Fourteen's weekly totals (PRD-004 US-417, src/counting); undefined from
   * a server that counts nobody, which offers no switch.
   */
  counting: z.boolean().optional().catch(undefined),
  /** The other app the offer card names (PRD-003 US-306); absent or broken = none. */
  offer: OfferSchema,
});

export type Me = z.infer<typeof MeSchema>;

export function readMe(client: ApiClient): Promise<Me> {
  return client.request(routes.me, { schema: MeSchema });
}
