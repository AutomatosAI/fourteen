// The health figures' own consent check (docs/api.md; PRD-003 section 8): the two things that carry
// a health figure, Share as percent (routes/weight-share.ts) and a coach turn with the week
// (routes/coaches.ts), need the wording that named them (HEALTH_CONSENT_VERSION) on record here and
// in Automatos: 403 health_consent_required until then. As photos/consent.ts does for photos, a
// person who agreed to an older wording uses everything else as before.

import type { AppDeps } from '../deps.js';
import { Failure } from '../http/failure.js';
import type { PersonId } from '../people/ids.js';
import { MESSAGES } from '../strings.js';
import { agreedSince, HEALTH_CONSENT_VERSION } from './store.js';

export const healthConsentRequired = (): Failure => new Failure(403, 'health_consent_required', MESSAGES.healthConsentRequired);

/** The week's averages from an Android phone: Health Connect's figures never go to a coach. */
export const weekNotTaken = (): Failure => new Failure(403, 'week_not_taken', MESSAGES.weekNotTaken);

/** Throws 403 health_consent_required unless the person agreed to the wording that names the figures. */
export async function refuseWithoutHealthConsent(deps: Pick<AppDeps, 'consents'>, personId: PersonId): Promise<void> {
  if (!agreedSince(await deps.consents.recordedVersions(personId), HEALTH_CONSENT_VERSION)) throw healthConsentRequired();
}
