// The other app the offer card names (PRD-003 US-306; docs/api.md, "The offer"): a quieter app for
// hard days, from three optional settings. `GET /v1/me` answers it as `offer`, and the app draws its
// own fixed card from it; nothing about the card is ever sent to the server.
//
// - OFFER_APP_NAME: the app's name as the card says it, 1 to 40 characters on one line.
// - OFFER_APP_IOS_URL: its page on the App Store, https on apps.apple.com and nothing else.
// - OFFER_APP_ANDROID_URL: its page on Google Play, https on play.google.com and nothing else.
// An address on any other host stops the server when it starts, named. The whole offer is null
// unless the name and at least one address are set; an address not set is null. No address carries
// anything about the person.

import { z } from 'zod';

import { httpsSecretAddress } from './setting-addresses.js';
import { isOneLine } from './text/names.js';

export const OFFER_NAME_MAX_CHARS = 40;
export const APP_STORE_HOST = 'apps.apple.com';
export const PLAY_STORE_HOST = 'play.google.com';

export type Offer = Readonly<{ name: string; iosUrl: string | null; androidUrl: string | null }>;

type Rule = Readonly<{ schema: z.ZodType<unknown>; reason: string }>;

/** An https address on exactly `host`, with no sign-in or fragment (a store page may carry a query). */
function storeAddress(host: string): Rule {
  return {
    schema: httpsSecretAddress.refine((value) => new URL(value).hostname === host),
    reason: `must be an https address on ${host}, with no sign-in or fragment`,
  };
}

export const OFFER_RULES: Readonly<Record<'OFFER_APP_NAME' | 'OFFER_APP_IOS_URL' | 'OFFER_APP_ANDROID_URL', Rule>> = {
  OFFER_APP_NAME: {
    schema: z.string().refine((value) => isOneLine(value.normalize('NFC'), OFFER_NAME_MAX_CHARS)).transform((value) => value.normalize('NFC')),
    reason: `must be the app's name: 1 to ${OFFER_NAME_MAX_CHARS} characters on one line`,
  },
  OFFER_APP_IOS_URL: storeAddress(APP_STORE_HOST),
  OFFER_APP_ANDROID_URL: storeAddress(PLAY_STORE_HOST),
};

const textOrNull = (value: unknown): string | null => (typeof value === 'string' ? value : null);

/** The offer from the checked settings, or null unless the name and an address are set. */
export function offerOf(values: Readonly<{ name: unknown; iosUrl: unknown; androidUrl: unknown }>): Offer | null {
  const name = textOrNull(values.name);
  const iosUrl = textOrNull(values.iosUrl);
  const androidUrl = textOrNull(values.androidUrl);
  if (name === null || (iosUrl === null && androidUrl === null)) return null;
  return Object.freeze({ name, iosUrl, androidUrl });
}
