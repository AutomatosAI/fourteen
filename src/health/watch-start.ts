// A workout started on the iPhone starts the watch too (PRD-009 US-908), when one is paired with
// Fourteen on it: Apple's startWatchApp opens the watch app, awake or not, and it opens a workout
// session (targets/watch/Workout/). Only the kind of activity goes with it, which the sensors need.
// Which workout it is, and everything after, comes over the link (docs/watch-link.md): nothing is
// mirrored. The iPhone's workout never waits for this and never fails with it. No watch, one out of
// reach, or a refusal is a watch that stays as it was. Its Android twin does nothing.

import { startWatchApp } from '@kingstinct/react-native-healthkit';

import { logger } from '../lib/logger';
import type { CheckInType } from '../today/schemas';
import { APPLE_ACTIVITY } from './records';

const classOf = (error: unknown) => (error instanceof Error ? error.name : typeof error);

/** True when the watch app was opened. `hasWatch`: one is paired and has Fourteen on it (the link's). */
export async function startOnWatch(
  type: CheckInType,
  hasWatch: () => Promise<boolean>,
): Promise<boolean> {
  try {
    if (!(await hasWatch())) return false;
    return await startWatchApp({ activityType: APPLE_ACTIVITY[type] });
  } catch (error) {
    logger.warn('[health] the watch was not started', classOf(error));
    return false;
  }
}
