// The store's age signal on iPhone (US-309): Apple's Declared Age Range through expo-age-range,
// on iOS 26 and later only (read.ts readApple checks the system's version first). The twin of
// native.android.ts; Metro picks the file by platform. The app has the
// com.apple.developer.declared-age-range entitlement (app.json); without the capability on the App
// ID the call fails, which is no answer.

import { requestAgeRangeAsync } from 'expo-age-range';
import { Platform } from 'react-native';

import { readApple } from './read';
import type { AgeReading } from './signal';

export function readAgeSignal(): Promise<AgeReading> {
  return readApple(Platform.Version, requestAgeRangeAsync);
}
