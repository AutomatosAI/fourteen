// One line of the player while the workout on screen is the watch's (PRD-009 US-909): "On your watch",
// that it took a later one's place, and Carry on here while the watch is out of reach. What the watch
// did not do is said once. Nothing for the iPhone's own workout.

import { View } from 'react-native';

import { useOneAtATime } from '../lib/one-at-a-time';
import { useTokens } from '../styles/theme';
import { Button, Text, useToast } from '../ui';
import { appWatchLink } from './app-link';
import { useIsWatchs, useRefusedWords } from './shown-player';
import { WATCH_COPY } from './strings';
import { useWatch } from './use-watch-link';

const LINE_LEVEL = 5;

export function OnWatchLine() {
  const { spacing } = useTokens();
  const toast = useToast();
  const once = useOneAtATime();
  const { near, gaveWay } = useWatch();
  const isWatchs = useIsWatchs();
  useRefusedWords(toast.show);
  if (!isWatchs) return null;
  const carryOn = () => once((done) => void appWatchLink().carryOnHere().finally(done));
  return (
    <View style={{ gap: spacing.space2, paddingHorizontal: spacing.space4 }}>
      <Text level={LINE_LEVEL} weight={600}>
        {WATCH_COPY.onWatch}
      </Text>
      {gaveWay ? <Text level={LINE_LEVEL}>{WATCH_COPY.gaveWay}</Text> : null}
      {near ? null : (
        <>
          <Text level={LINE_LEVEL} tone="muted">
            {WATCH_COPY.carryOnNote}
          </Text>
          <Button
            label={WATCH_COPY.carryOn}
            variant="outline"
            size="sm"
            onPress={carryOn}
            fullWidth
          />
        </>
      )}
    </View>
  );
}
