// "Training now: Tom" on Today's plan card (PRD-004 US-413), with one tap to be in for today while the
// card itself asks about tomorrow; once they are, it says so. On the card that asks about today, its
// own "I'm in" serves, and the line stands alone.

import { View } from 'react-native';

import type { MemberRef } from '../group/member-ref';
import { useTokens } from '../styles/theme';
import { Button, Text } from '../ui';
import { trainingNowWords } from './now';
import { TRAINING_NOW_COPY } from './strings';

export type JoinToday =
  Readonly<{ kind: 'offer'; busy: boolean; onJoin: () => void }> | Readonly<{ kind: 'in' }>;

export type TrainingNowLineProps = Readonly<{
  members: readonly MemberRef[];
  /** Today's own "I'm in": nothing where the card asks it, or the person has trained today. */
  join?: JoinToday;
}>;

function Join({ join }: { readonly join: JoinToday }) {
  return join.kind === 'in' ? (
    <Text level={4} tone="muted">
      {TRAINING_NOW_COPY.youreIn}
    </Text>
  ) : (
    <Button
      label={TRAINING_NOW_COPY.imInToday}
      variant="outline"
      onPress={join.onJoin}
      busy={join.busy}
      fullWidth
    />
  );
}

export function TrainingNowLine({ members, join }: TrainingNowLineProps) {
  const { spacing } = useTokens();
  if (members.length === 0) return null;
  return (
    <View style={{ gap: spacing.space2 }}>
      <Text level={4} weight={600}>
        {trainingNowWords(members)}
      </Text>
      {join === undefined ? null : <Join join={join} />}
    </View>
  );
}
