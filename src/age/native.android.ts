// The store's age signal on Android (US-309): Google's Play Age Signals through expo-age-range.
// The twin of native.ts. An app not installed from Play, an old Play Store or no network fails with
// Play's own error, and a person Play knows nothing about answers nulls: both are no answer.

import { requestAgeRangeAsync } from 'expo-age-range';

import { readGoogle } from './read';
import type { AgeReading } from './signal';

export function readAgeSignal(): Promise<AgeReading> {
  return readGoogle(requestAgeRangeAsync);
}
