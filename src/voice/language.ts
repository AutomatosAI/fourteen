// The language the voice speaks: the words are English, so the phone's own English where it is in
// English, else British English. Pure over how the phone's locale is read.

import { logger } from '../lib/logger';

export const FALLBACK_ENGLISH = 'en-GB';

const ENGLISH = /^en(?:[-_](?:[a-z]{4}[-_])?([a-z]{2}|\d{3})(?![a-z0-9]))?/i;

const fromIntl = (): string => Intl.DateTimeFormat().resolvedOptions().locale;

export function englishLocale(read: () => string = fromIntl): string {
  try {
    const region = ENGLISH.exec(read())?.[1];
    return region === undefined ? FALLBACK_ENGLISH : `en-${region.toUpperCase()}`;
  } catch (error) {
    logger.warn('[voice] the phone did not give its language', error);
    return FALLBACK_ENGLISH;
  }
}
