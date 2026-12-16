// Opens a page from the one table (links-out.ts) in the phone's own browser: Linking hands an
// https address to the system, which opens Safari or the default browser, never a web view in the
// app. A page the build has no address for opens nothing; a failure is logged by its class only.
// A store page (the offer card) opens only when links-out.ts's check takes it, and is not logged.

import { Linking } from 'react-native';

import { logger } from '../lib/logger';
import { OUTSIDE_PAGES, storePageOf, type OutsidePage } from './links-out';

export function openPage(page: OutsidePage): void {
  const address = OUTSIDE_PAGES[page];
  if (address === null) return;
  Linking.openURL(address).catch((error: unknown) => {
    logger.warn(
      '[links] the browser did not open',
      error instanceof Error ? error.name : 'unknown',
    );
  });
}

/**
 * Opens a store page that storePageOf (links-out.ts) took; anything else opens nothing. Answers
 * whether it opened, for the screen to say so: nothing about it is logged (the offer card, PRD-003
 * US-306, is never recorded anywhere).
 */
export async function openStorePage(address: string, phone: 'ios' | 'android'): Promise<boolean> {
  const page = storePageOf(address, phone);
  if (page === null) return false;
  try {
    await Linking.openURL(page);
    return true;
  } catch {
    return false;
  }
}
