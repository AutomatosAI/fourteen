// The Start button of a workout (PRD-002 US-204), on the item screen and on a coach's draft. With no
// workout under way it starts this one and opens the player. With one under way, running, paused or
// finished and not yet checked in, it asks first (startAsk): start this one and put that one away,
// or carry on with that one, which may be the one on the person's watch. Nothing is put away without
// the person saying so. Under it, Train together (src/together), where the workout is one the server
// holds; and, for somebody whose watch has Fourteen on it, that the watch runs one workout at a time
// (src/watch).

import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { routes } from '../navigation/routes';
import { TrainTogether } from '../together/TrainTogether';
import { useTokens } from '../styles/theme';
import { useTellTrainingNow } from '../training-now/use-tell';
import { Button, Sheet, Text } from '../ui';
import { useShownPlayer } from '../watch/shown-player';
import { OneWorkoutLine } from '../watch/WatchWords';
import { startAsk, type StartInput } from './player';
import { START_COPY } from './strings';
import { startWorkout } from './use-player';

type StartWorkoutProps = Readonly<{
  label: string;
  /** Which workout it starts, where several buttons carry the same label. */
  accessibilityLabel?: string;
  /** What to start: read when the person says so. */
  input: () => Omit<StartInput, 'now'>;
  /** Whether Train together says what the others see: once on a page with several of them. */
  togetherLine?: boolean;
}>;

export function StartWorkout({
  label,
  accessibilityLabel,
  input,
  togetherLine,
}: StartWorkoutProps) {
  const router = useRouter();
  const { spacing } = useTokens();
  const current = useShownPlayer();
  const [asking, setAsking] = useState(false);
  const ask = startAsk(current);
  const tellGroup = useTellTrainingNow();
  const go = () => {
    setAsking(false);
    startWorkout(input());
    router.push(routes.workoutPlayer);
    // after the player is open, and not waited for: a start and only a start, never "Carry on"
    tellGroup();
  };
  const carryOn = () => {
    setAsking(false);
    router.push(routes.workoutPlayer);
  };
  return (
    <>
      <Button
        label={label}
        accessibilityLabel={accessibilityLabel}
        onPress={ask === null ? go : () => setAsking(true)}
        fullWidth
      />
      {togetherLine === false ? null : <OneWorkoutLine />}
      <TrainTogether input={input} line={togetherLine} />
      <Sheet visible={asking && ask !== null} onClose={() => setAsking(false)}>
        <View style={{ gap: spacing.space4, padding: spacing.space4 }}>
          <Text variant="title" level={3} accessibilityRole="header">
            {START_COPY.title}
          </Text>
          <Text level={4}>
            {ask?.finished ? START_COPY.finished(ask.title) : START_COPY.running(ask?.title ?? '')}
          </Text>
          <Button label={START_COPY.start} onPress={go} fullWidth />
          <Button label={START_COPY.carryOn} variant="ghost" onPress={carryOn} fullWidth />
        </View>
      </Sheet>
    </>
  );
}
