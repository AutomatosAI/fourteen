// Sends the invite as text through the phone's own share sheet (US-111: Messages, WhatsApp, Mail,
// and the sheet's Copy). The person closing the sheet is not a failure; a sheet that cannot open is
// logged by its class only (the text holds the code) and answered false so the screen can say so.

import { Share } from 'react-native';

import { logger } from '../lib/logger';
import { inviteShareText } from './group-view';
import type { Invite } from './schemas';

export async function shareInvite(groupName: string, invite: Invite): Promise<boolean> {
  try {
    await Share.share({ message: inviteShareText(groupName, invite) });
    return true;
  } catch (error) {
    logger.warn(
      '[group] the share sheet did not open',
      error instanceof Error ? error.name : typeof error,
    );
    return false;
  }
}
