// Sends the league's code as text through the phone's own share sheet, as a group's invite is sent
// (src/group/share-invite.ts). The person closing the sheet is not a failure; one that cannot open
// is logged by its class only (the text holds the code) and answered false so the screen says so.

import { Share } from 'react-native';

import { logger } from '../lib/logger';
import { LEAGUE_OWNER_COPY } from './strings';

export async function shareLeagueCode(leagueName: string, code: string): Promise<boolean> {
  try {
    await Share.share({ message: LEAGUE_OWNER_COPY.shareText(leagueName, code) });
    return true;
  } catch (error) {
    logger.warn(
      '[league] the share sheet did not open',
      error instanceof Error ? error.name : typeof error,
    );
    return false;
  }
}
