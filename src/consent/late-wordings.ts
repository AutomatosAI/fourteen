// The wordings that came after most people had agreed, each asked for in its place at the first use
// of what it names (MoreFirst.tsx): the week ahead's ("2027-05", PRD-004 section 9), and training
// together's and a group's dinners' ("2027-06", PRD-009 section 9). `needed` is whether this person
// still has to be shown it, and `refusal` the server's own word for the same. Pure.

import { isApiError } from '../api/errors';
import type { Me } from '../onboarding/me';
import { needsMoreConsent, needsSharedConsent } from './health';
import { MORE_VERSION, SHARED_VERSION } from './strings';

export type LateWording = Readonly<{
  version: string;
  needed: (consent: Me['consent']) => boolean;
  /** The 403's code when the server refuses for want of it. */
  refusal: string;
}>;

export const MORE_WORDING: LateWording = Object.freeze({
  version: MORE_VERSION,
  needed: needsMoreConsent,
  refusal: 'more_consent_required',
});

export const SHARED_WORDING: LateWording = Object.freeze({
  version: SHARED_VERSION,
  needed: needsSharedConsent,
  refusal: 'shared_consent_required',
});

/** Whether the lines are shown first: also while the phone has not read the person yet. */
export function asksFirst(wording: LateWording, consent: Me['consent'] | undefined): boolean {
  return consent === undefined || wording.needed(consent);
}

/** The server refused for want of this wording, and no other. */
export function isRefusalFor(wording: LateWording, error: unknown): boolean {
  return isApiError(error) && error.code === wording.refusal;
}
