// The programme's next session on another screen (PRD-004 US-411: this week's, src/week-plan): which
// it is, at the step the person is at, Start, and the way to the programme. Nothing while they follow
// none. Only the person sees it.

import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { useTokens } from '../styles/theme';
import { Button, Card, Text } from '../ui';
import { StartWorkout } from '../workouts/StartWorkout';
import { startInputOf } from './next-session';
import { programmePath } from './programme-path';
import { PROGRAMME_COPY } from './strings';
import { useNextSession } from './use-next-session';

export function NextSessionCard() {
  const router = useRouter();
  const { spacing } = useTokens();
  const next = useNextSession();
  if (next === null) return null;
  const { title } = next.workout;
  return (
    <Card header={{ label: PROGRAMME_COPY.nextSession }}>
      <View style={{ gap: spacing.space3 }}>
        <Text variant="title" level={3} accessibilityRole="header">
          {title}
        </Text>
        <Text level={4} tone="muted">
          {`${next.programmeTitle} · ${PROGRAMME_COPY.position(next.session + 1, next.sessions)}`}
        </Text>
        <StartWorkout
          label={PROGRAMME_COPY.start}
          accessibilityLabel={PROGRAMME_COPY.startNamed(title)}
          input={() => startInputOf(next)}
        />
        <Button
          label={PROGRAMME_COPY.open}
          variant="outline"
          onPress={() => router.push(programmePath(next.programmeId))}
          fullWidth
        />
      </View>
    </Card>
  );
}
