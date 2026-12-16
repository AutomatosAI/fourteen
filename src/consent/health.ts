// The wording that names the weight percent and the week's averages ("2027-03", PRD-003 section 8),
// as GET /v1/me answers it. A server before it (no `consent.health`, or a current wording older
// than "2027-03") offers neither switch: nothing would take what it sends. A person without it is
// asked for the lines they have not seen before either switch goes on. Pure.

import type { Me } from '../onboarding/me';
import { CONSENT_VERSION } from './strings';

type Consent = Me['consent'];

/** Whether the server takes the weight percent and the week (both switches are offered). */
export function healthOffered(consent: Consent): boolean {
  return consent.health !== undefined && consent.current === CONSENT_VERSION;
}

/** True until the person has agreed to the wording that names them. */
export function needsHealthConsent(consent: Consent): boolean {
  return consent.health !== true;
}
