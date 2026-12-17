// A drawn card shared as a picture: the invite card (C-19) and the picture of the week (PRD-004
// US-407, src/wrapped). The drawn card is captured to a PNG file on the phone
// (react-native-view-shot) and handed to the system share sheet (expo-sharing), on both platforms.
// React Native's own Share sends only text on Android, so it cannot carry the picture. The file is
// released (releaseCapture deletes a tmpfile capture) once the share sheet closes, shared or not;
// the person closing the sheet is not a failure. A failure is logged by its class only and answered
// false so the sheet can say so. __tests__/share-picture.test.ts holds it over fakes of both
// libraries; each card's own files hold its words.

import * as Sharing from 'expo-sharing';
import type { RefObject } from 'react';
import type { View } from 'react-native';
import { captureRef, releaseCapture } from 'react-native-view-shot';

import { logger } from '../lib/logger';

const classOf = (error: unknown) => (error instanceof Error ? error.name : typeof error);

function release(uri: string | null): void {
  if (uri === null) return;
  try {
    releaseCapture(uri);
  } catch (error) {
    logger.warn('[share-picture] the picture was not released', classOf(error));
  }
}

export async function sharePicture(card: RefObject<View | null>, title: string): Promise<boolean> {
  let uri: string | null = null;
  try {
    if (!(await Sharing.isAvailableAsync())) return false;
    uri = await captureRef(card, { format: 'png', quality: 1, result: 'tmpfile' });
    await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: title });
    return true;
  } catch (error) {
    logger.warn('[share-picture] the picture did not share', classOf(error));
    return false;
  } finally {
    release(uri);
  }
}
