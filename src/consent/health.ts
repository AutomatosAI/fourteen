// The wording that names the weight percent and the week's averages ("2027-03", PRD-003 section 8),
// as GET /v1/me answers it. A server before it (no `consent.health`, or a current wording older
// than "2027-03") offers neither switch: nothing would take what it sends. A person without it is
// asked for the lines they have not seen before either switch goes on. The same for the wording that
// names steps and distance shared with a group ("2027-04", `consent.activity`), for the week ahead
// ("2027-05", `consent.more`), and for what people do together ("2027-06", `consent.shared`). Pure.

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

/**
 * Whether the server takes a week's steps and distance for the group ("2027-04"): a server before it
 * sends no `consent.activity`, and offers neither switch.
 */
export function activityOffered(consent: Consent): boolean {
  return consent.activity !== undefined;
}

/** True until the person has agreed to the wording that names steps and distance shared. */
export function needsActivityConsent(consent: Consent): boolean {
  return consent.activity !== true;
}

/** Whether the server has the week ahead ("2027-05", PRD-004): one before it sends no `consent.more`. */
export function moreOffered(consent: Consent): boolean {
  return consent.more !== undefined;
}

/** True until the person has agreed to the wording that names the week ahead. */
export function needsMoreConsent(consent: Consent): boolean {
  return consent.more !== true;
}

/**
 * Whether the server has training together and a group's dinners ("2027-06", PRD-009): one before them
 * sends no `consent.shared`, and the app offers neither.
 */
export function sharedOffered(consent: Consent): boolean {
  return consent.shared !== undefined;
}

/** True until the person has agreed to the wording that names them. */
export function needsSharedConsent(consent: Consent): boolean {
  return consent.shared !== true;
}
