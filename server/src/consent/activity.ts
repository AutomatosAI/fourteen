// Steps and distance's own consent check (docs/api.md, "Steps and distance shared"): sharing a week's
// steps or distance with a group needs the wording that named it (ACTIVITY_CONSENT_VERSION) on record
// here and in Automatos: 403 activity_consent_required until then. As consent/health.ts does for
// the health figures, a person who agreed to an older wording uses everything else as before.

import type { AppDeps } from '../deps.js';
import { Failure } from '../http/failure.js';
import type { PersonId } from '../people/ids.js';
import { MESSAGES } from '../strings.js';
import { ACTIVITY_CONSENT_VERSION, agreedSince } from './store.js';

export const activityConsentRequired = (): Failure =>
  new Failure(403, 'activity_consent_required', MESSAGES.activityConsentRequired);

/** Throws 403 activity_consent_required unless the person agreed to the wording that names the share. */
export async function refuseWithoutActivityConsent(deps: Pick<AppDeps, 'consents'>, personId: PersonId): Promise<void> {
  if (!agreedSince(await deps.consents.recordedVersions(personId), ACTIVITY_CONSENT_VERSION)) throw activityConsentRequired();
}
