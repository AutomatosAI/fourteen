// The invite card shared as a picture (C-19): the drawn card is captured to a PNG file on the phone
// (react-native-view-shot) and handed to the system share sheet (expo-sharing), on both platforms.
// React Native's own Share sends only text on Android, so it cannot carry the picture. The file
// stays in the app's temporary folder; the person closing the sheet is not a failure. A failure is
// logged by its class only and answered false so the sheet can say so. No test imports this file:
// invite-card.ts holds the words.

import * as Sharing from 'expo-sharing';
import type { RefObject } from 'react';
import type { View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { logger } from '../lib/logger';

const classOf = (error: unknown) => (error instanceof Error ? error.name : typeof error);

export async function sharePicture(card: RefObject<View | null>, title: string): Promise<boolean> {
  try {
    if (!(await Sharing.isAvailableAsync())) return false;
    const uri = await captureRef(card, { format: 'png', quality: 1, result: 'tmpfile' });
    await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: title });
    return true;
  } catch (error) {
    logger.warn('[group] the invite picture did not share', classOf(error));
    return false;
  }
}
