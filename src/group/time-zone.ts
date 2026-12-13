// The phone's time zone, sent as the group's when it starts (docs/api.md POST /v1/groups: an IANA
// zone; a week runs Monday to Sunday in it, PRD-001 6.1). Read from the JavaScript engine's own
// Intl, which both phones' engines answer from the system setting: no native module. A zone that
// is not a name (an engine that answers nothing) falls back to UTC, and says so in the log.

import { logger } from '../lib/logger';

export const FALLBACK_ZONE = 'UTC';

/** "Europe/Lisbon", "America/Argentina/Buenos_Aires", "UTC": letters, digits, _ + - and slashes. */
const ZONE_NAME = /^[A-Za-z][A-Za-z0-9_+-]*(?:\/[A-Za-z0-9_+-]+)*$/;

type ReadZone = () => string | undefined;

const fromIntl: ReadZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export function phoneTimeZone(read: ReadZone = fromIntl): string {
  try {
    const zone = read();
    if (zone && ZONE_NAME.test(zone)) return zone;
  } catch {
    // an engine without Intl: the fallback below
  }
  logger.warn('[group] the phone gave no time zone; the group starts in UTC');
  return FALLBACK_ZONE;
}
