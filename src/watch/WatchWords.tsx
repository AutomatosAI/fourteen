// Two sentences the iPhone says only to somebody whose watch has Fourteen on it: under Sign out, Leave
// the group and Delete all my data, that the watch is cleared too (docs/watch-link.md, "Every way of
// clearing"); and beside Start, that a workout begun here ends one in another app on the watch. Apple
// gives no way to know beforehand whether there is one, so it is said each time and Start is the yes.

import { WATCH_WORKOUT_COPY } from '../health/strings';
import { Text } from '../ui';
import { WATCH_COPY } from './strings';
import { useWatch } from './use-watch-link';

const LEVEL = 5;

export function WatchClearedLine() {
  if (!useWatch().ready) return null;
  return (
    <Text level={LEVEL} tone="muted">
      {WATCH_COPY.leaving}
    </Text>
  );
}

export function OneWorkoutLine() {
  if (!useWatch().ready) return null;
  return (
    <Text level={LEVEL} tone="muted">
      {WATCH_WORKOUT_COPY.onlyOne}
    </Text>
  );
}
