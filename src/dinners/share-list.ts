// Sends the shopping list as plain text through the phone's own share sheet, as the invite goes
// (src/group/share-invite.ts). The person closing the sheet is not a failure; a sheet that cannot
// open is logged by its class only and answered false, so the screen can say so.

import { Share } from 'react-native';

import { logger } from '../lib/logger';
import { listText, type ListAisle } from './shopping';

export async function shareList(list: readonly ListAisle[]): Promise<boolean> {
  try {
    await Share.share({ message: listText(list) });
    return true;
  } catch (error) {
    logger.warn(
      '[dinners] the share sheet did not open',
      error instanceof Error ? error.name : typeof error,
    );
    return false;
  }
}
