// The words Health's screens put together, pure: what a phone whose store cannot be read is told,
// and C-13's lines for a workout found ("From Apple Health, Saturday 16 January"; "Gym, 52 min,
// 18:10."), on the phone's clock.

import { clockTime, longDate } from '../lib/calendar';
import { CHECK_IN_COPY } from '../today/strings';
import type { CheckIn } from '../today/schemas';
import { FOUND_COPY, HEALTH_MISSING_COPY } from './strings';
import type { HealthAvailability } from './types';

export type MissingWords = Readonly<{ title: string; body: string }>;

/** What a phone without a store that can be read is told; null when it can be read. */
export function missingWords(found: HealthAvailability, store: string): MissingWords | null {
  switch (found) {
    case 'available':
      return null;
    case 'not-installed':
      return {
        title: HEALTH_MISSING_COPY.notInstalledTitle,
        body: HEALTH_MISSING_COPY.notInstalledBody,
      };
    case 'needs-update':
      return {
        title: HEALTH_MISSING_COPY.needsUpdateTitle,
        body: HEALTH_MISSING_COPY.needsUpdateBody,
      };
    default:
      return {
        title: HEALTH_MISSING_COPY.unsupportedTitle(store),
        body: HEALTH_MISSING_COPY.unsupportedBody,
      };
  }
}

export type FoundWords = Readonly<{ from: string; line: string }>;

/** The found sheet's two lines, for the check-in the server kept. */
export function foundWords(checkIn: CheckIn, store: string): FoundWords {
  const started = new Date(checkIn.startedAt);
  return {
    from: FOUND_COPY.from(store, longDate(checkIn.date)),
    line: FOUND_COPY.line(CHECK_IN_COPY.types[checkIn.type], checkIn.minutes, clockTime(started)),
  };
}
