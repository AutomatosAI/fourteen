// "Copy code" (C-05 step 3, C-GS): the invite's six characters on the phone's clipboard
// (expo-clipboard). A failure is logged by its class only (never the code) and answered false.

import * as Clipboard from 'expo-clipboard';

import { logger } from '../lib/logger';

export async function copyCode(code: string): Promise<boolean> {
  try {
    return await Clipboard.setStringAsync(code);
  } catch (error) {
    logger.warn(
      '[group] the code did not copy',
      error instanceof Error ? error.name : typeof error,
    );
    return false;
  }
}
