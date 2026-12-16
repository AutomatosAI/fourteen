// Boards while the person has stepped back in this group (US-302): "You've stepped back" with
// "Come back" beside it, which turns Step back off at once (and back on, with the reason said, if
// the server refuses: use-sharing.ts). Nothing is drawn otherwise.

import { View } from 'react-native';

import { useTokens } from '../styles/theme';
import { Button, Card, Text } from '../ui';
import { withSteppedBack } from './step-back';
import { STEP_BACK_COPY } from './strings';
import { useSaveSharing, useSharing } from './use-sharing';

export function SteppedBackCard() {
  const { spacing } = useTokens();
  const sharing = useSharing().data;
  const save = useSaveSharing();
  if (sharing?.steppedBack !== true) return null;
  return (
    <Card>
      <View style={{ gap: spacing.space2 }}>
        <Text variant="title" level={4} accessibilityRole="header">
          {STEP_BACK_COPY.boardsTitle}
        </Text>
        <Text level={4} tone="muted">
          {STEP_BACK_COPY.boardsLine}
        </Text>
        <Button
          label={STEP_BACK_COPY.comeBack}
          variant="outline"
          size="sm"
          onPress={() => save.mutate(withSteppedBack(sharing, false))}
          busy={save.isPending}
        />
      </View>
    </Card>
  );
}
