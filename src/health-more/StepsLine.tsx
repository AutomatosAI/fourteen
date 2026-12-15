// Today's steps line (US-210): "6,240 steps today · 41,300 this week", read on this phone and shown
// only to the person, once they have asked for steps on Me. Nothing is drawn before that, while it
// is read, or when the store has none: Today stays as it was.

import { View } from 'react-native';

import { useTokens } from '../styles/theme';
import { WhoSees } from '../today/WhoSees';
import { Card, Text } from '../ui';
import { useMoreAvailable, useMoreReadings } from './use-health-more';
import { foundLines } from './words';

const STEPS = ['steps'] as const;

export function StepsLine() {
  const { spacing } = useTokens();
  const available = useMoreAvailable();
  const steps = useMoreReadings(STEPS, null).steps;
  if (available !== 'available' || steps?.state !== 'found') return null;
  return (
    <Card padding="space4">
      <View style={{ gap: spacing.space1 }}>
        <Text level={4} weight={600}>
          {foundLines(steps.found).join(' · ')}
        </Text>
        <WhoSees seen="you" />
      </View>
    </Card>
  );
}
