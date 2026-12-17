// The week's dinners on another screen (PRD-004 US-404: the week's): a small card with each dinner
// against its day, or how to plan them, that opens the dinners for that week. It reads what it needs
// and draws nothing against a server without dinners. Only the person sees it.

import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { useTokens } from '../styles/theme';
import { Button, Card, Text } from '../ui';
import { cardWords } from './card';
import { dinnersPath } from './paths';
import { DINNERS_COPY } from './strings';
import { useDinners, useDinnersOffer } from './use-dinners';
import { usePlanner, useUndecided } from './use-planner';

export type DinnersCardProps = Readonly<{
  /** The week's Monday, YYYY-MM-DD. */
  week: string;
}>;

function Nights({ week }: DinnersCardProps) {
  const router = useRouter();
  const { spacing } = useTokens();
  const { state } = usePlanner();
  const { draft } = useUndecided(week);
  const { line, nights, action } = cardWords({
    week,
    planner: state,
    draft,
    kept: useDinners(week).data,
  });
  return (
    <Card header={{ label: DINNERS_COPY.title }}>
      <View style={{ gap: spacing.space2 }}>
        {nights.map((night) => (
          <Text key={night.key} level={4}>
            {night.words}
          </Text>
        ))}
        {line === null ? null : (
          <Text level={4} tone="muted">
            {line}
          </Text>
        )}
        <Button
          label={action}
          variant="outline"
          onPress={() => router.push(dinnersPath(week))}
          fullWidth
        />
      </View>
    </Card>
  );
}

export function DinnersCard({ week }: DinnersCardProps) {
  const { offered } = useDinnersOffer();
  return offered ? <Nights week={week} /> : null;
}
