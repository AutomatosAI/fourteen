// Training together's and a group's dinners' own consent check (docs/api.md, "The wording 2027-06";
// PRD-009 section 9): what shows a person to their group there needs the wording that named it
// (SHARED_CONSENT_VERSION) on record here and in Automatos: 403 shared_consent_required until then. As
// consent/more.ts does for the week ahead, a person who agreed to an older wording uses everything
// else as before; reading, leaving and taking away never need it.

import type { AppDeps } from '../deps.js';
import { sharedConsentRequired } from '../http/failure.js';
import type { PersonId } from '../people/ids.js';
import { agreedSince, SHARED_CONSENT_VERSION } from './store.js';

/** Whether the person agreed to the wording that names training together and a group's dinners. */
export async function hasSharedConsent(deps: Pick<AppDeps, 'consents'>, personId: PersonId): Promise<boolean> {
  return agreedSince(await deps.consents.recordedVersions(personId), SHARED_CONSENT_VERSION);
}

/** Throws 403 shared_consent_required unless the person agreed to it. */
export async function refuseWithoutSharedConsent(deps: Pick<AppDeps, 'consents'>, personId: PersonId): Promise<void> {
  if (!(await hasSharedConsent(deps, personId))) throw sharedConsentRequired();
}
