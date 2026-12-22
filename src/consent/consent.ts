// Agreeing (docs/api.md POST /v1/consent): the wording's version, recorded on the server and then
// in Automatos. What a refusal means for the screen: the wording changed (409
// consent_version_stale), the answer kept but not finished (502 automatos_unavailable, or 503
// automatos_busy while another of the person's agreeing calls is still recording it: the same call
// finishes it), or anything else in the taxonomy's words. Pure over an ApiClient.

import { z } from 'zod';

import type { ApiClient } from '../api/client';
import { isApiError, userMessage } from '../api/errors';
import { onboardingRoutes } from '../onboarding/routes';
import type { Me } from '../onboarding/me';
import { CONSENT_NOTES, CONSENT_VERSION, MORE_VERSION, SHARED_VERSION } from './strings';
import { KNOWN_VERSIONS } from './wording';

const AgreedSchema = z.object({ agreed: z.literal(true), version: z.string() });

export function agree(client: ApiClient, version: string = CONSENT_VERSION): Promise<unknown> {
  return client.request(onboardingRoutes.consent, { body: { version }, schema: AgreedSchema });
}

/**
 * True when the server asks for a wording this app does not hold the words of (a newer one). A
 * server still on an older wording this app knows is not ahead of it: the app shows and records
 * that one (wordingVersion).
 */
export function appIsBehind(current: string): boolean {
  return !KNOWN_VERSIONS.includes(current);
}

/** The wording the consent step shows and records: the server's current one when this app has it. */
export function wordingVersion(current: string | undefined): string {
  return current !== undefined && KNOWN_VERSIONS.includes(current) ? current : CONSENT_VERSION;
}

/**
 * The wording a new person is shown and agrees to at the start: the newest this app holds when the
 * server takes it (`consent.shared` sent: PRD-009 section 9; `consent.more`: PRD-004 section 9), so
 * they are not asked again later; else the server's current one. Every switch it names is still off.
 */
export function firstRunVersion(consent: Me['consent'] | undefined): string {
  if (consent?.shared !== undefined) return SHARED_VERSION;
  return consent?.more === undefined ? wordingVersion(consent?.current) : MORE_VERSION;
}

export type AgreeRefusal = Readonly<{
  words: string;
  /** Read the person again: the wording on record moved (409). */
  readAgain: boolean;
}>;

export function agreeRefusal(error: unknown, now?: number): AgreeRefusal {
  const code = isApiError(error) ? error.code : undefined;
  if (code === 'consent_version_stale') return { words: CONSENT_NOTES.changed, readAgain: true };
  if (code === 'automatos_unavailable' || code === 'automatos_busy')
    return { words: CONSENT_NOTES.notFinished, readAgain: false };
  return { words: userMessage(error, now), readAgain: false };
}
