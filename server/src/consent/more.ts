// The week ahead's own consent check (docs/api.md, "The wording 2027-05"; PRD-004 section 9): what it
// adds that is kept or shown needs the wording that named it (MORE_CONSENT_VERSION) on record here and
// in Automatos: 403 more_consent_required until then. As consent/activity.ts does for steps and
// distance, a person who agreed to an older wording uses everything else as before.

import type { AppDeps } from '../deps.js';
import { Failure } from '../http/failure.js';
import type { PersonId } from '../people/ids.js';
import { MESSAGES } from '../strings.js';
import { agreedSince, MORE_CONSENT_VERSION } from './store.js';

export const moreConsentRequired = (): Failure => new Failure(403, 'more_consent_required', MESSAGES.moreConsentRequired);

/** Whether the person agreed to the wording that names the week ahead. */
export async function hasMoreConsent(deps: Pick<AppDeps, 'consents'>, personId: PersonId): Promise<boolean> {
  return agreedSince(await deps.consents.recordedVersions(personId), MORE_CONSENT_VERSION);
}

/** Throws 403 more_consent_required unless the person agreed to it. */
export async function refuseWithoutMoreConsent(deps: Pick<AppDeps, 'consents'>, personId: PersonId): Promise<void> {
  if (!(await hasMoreConsent(deps, personId))) throw moreConsentRequired();
}
