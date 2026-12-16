// The person for this session (docs/api.md GET /v1/me): their name, their consent, their group and
// their targets, and what the server offers (Chef reading a photo), parsed with zod. The onboarding gate decides every step from it (gate.ts), so it is the first
// call the app makes once signed in, and with POST /v1/consent the only one before the person
// agrees. The person's product id is in the answer and is never read.

import { z } from 'zod';

import type { ApiClient } from '../api/client';
import { routes } from '../api/routes';
import { RoleSchema } from '../group/schemas';
import { TargetsSchema } from '../targets/targets';

const NO_CAPABILITIES = Object.freeze({ chefPhotos: false });

const CapabilitiesSchema = z
  .object({ chefPhotos: z.boolean().catch(false) })
  .catch(NO_CAPABILITIES);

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
  }),
  group: z.object({ id: z.string().min(1), name: z.string().min(1), role: RoleSchema }).nullable(),
  /** The person's targets in their group; null until set, or while in no group. */
  targets: TargetsSchema.nullable(),
  /** What the server offers beyond the base (US-209): absent from a server before photos = off. */
  capabilities: CapabilitiesSchema,
});

export type Me = z.infer<typeof MeSchema>;

export function readMe(client: ApiClient): Promise<Me> {
  return client.request(routes.me, { schema: MeSchema });
}
