// Agreeing (docs/api.md POST /v1/consent): the wording's version, recorded on the server and then
// in Automatos. What a refusal means for the screen: the wording changed (409
// consent_version_stale), the answer kept but not finished (502 automatos_unavailable, or 503
// automatos_busy while another of the person's agreeing calls is still recording it: the same call
// finishes it), or anything else in the taxonomy's words. Pure over an ApiClient.

import { z } from 'zod';

import type { ApiClient } from '../api/client';
import { isApiError, userMessage } from '../api/errors';
import { onboardingRoutes } from '../onboarding/routes';
import { CONSENT_NOTES, CONSENT_VERSION } from './strings';

const AgreedSchema = z.object({ agreed: z.literal(true), version: z.string() });

export function agree(client: ApiClient, version: string = CONSENT_VERSION): Promise<unknown> {
  return client.request(onboardingRoutes.consent, { body: { version }, schema: AgreedSchema });
}

/** True when the server's current wording is not the one this app shows. */
export function appIsBehind(current: string, version: string = CONSENT_VERSION): boolean {
  return current !== version;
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
