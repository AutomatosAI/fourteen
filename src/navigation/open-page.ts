// Opens a page from the one table (links-out.ts) in the phone's own browser: Linking hands an
// https address to the system, which opens Safari or the default browser, never a web view in the
// app. A page the build has no address for opens nothing; a failure is logged by its class only.

import { Linking } from 'react-native';

import { logger } from '../lib/logger';
import { OUTSIDE_PAGES, type OutsidePage } from './links-out';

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
