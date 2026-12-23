// "Carry on" (PRD-002 US-204): while a workout is under way on this phone, Today and Workouts show
// it with the move it is at, so a closed app opens again where it was. Put it away forgets it.
// Nothing is drawn when none is under way. One the person's watch has is shown too, and only the watch
// can put it away (src/watch).

import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { HereOnly } from '../layout/HereOnly';
import { routes } from '../navigation/routes';
import { useTokens } from '../styles/theme';
import { Button, Card, Text } from '../ui';
import { useIsWatchs, useShownPlayer } from '../watch/shown-player';
import { WATCH_COPY } from '../watch/strings';
import { currentStep } from './player';
import { moveCount, nextMove, stepsOf } from './steps';
import { CARRY_ON_COPY } from './strings';
import { putAwayWorkout } from './use-player';
import type { Player } from './player';

function lineOf(player: Player): string {
  const step = currentStep(player);
  const { title } = player.workout;
  if (step === null) return CARRY_ON_COPY.finished(title);
  const total = moveCount(player.workout);
  const number =
    step.kind === 'move'
      ? step.number
      : (nextMove(stepsOf(player.workout), player.index)?.number ?? total);
  return CARRY_ON_COPY.line(title, number, total);
}

export function CarryOnCard() {
  const router = useRouter();
  const { spacing } = useTokens();
  const player = useShownPlayer();
  const isWatchs = useIsWatchs();
  if (player === null) return null;
  return (
    <Card selected>
      <View style={{ gap: spacing.space2 }}>
        <Text variant="title" level={4} accessibilityRole="header">
          {isWatchs ? WATCH_COPY.onWatch : CARRY_ON_COPY.title}
        </Text>
        <Text level={4} tone="muted">
          {lineOf(player)}
        </Text>
        <HereOnly />
        <Button
          label={CARRY_ON_COPY.open}
          onPress={() => router.push(routes.workoutPlayer)}
          fullWidth
        />
        {isWatchs ? null : (
          <Button
            label={CARRY_ON_COPY.putAway}
            variant="ghost"
            onPress={putAwayWorkout}
            fullWidth
          />
        )}
      </View>
    </Card>
  );
}
