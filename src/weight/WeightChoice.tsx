// The Weight row (C-07 Your targets, and Me): "Off" or "Only me", with "Your weight never leaves
// this phone." and "Only you". "Share as percent" is not offered (US-109). The choice takes effect
// at once on this phone: it is never sent.

import { View } from 'react-native';

import { useTokens } from '../styles/theme';
import { WhoSees } from '../today/WhoSees';
import { Card, SegmentedControl, Text } from '../ui';
import { WEIGHT_COPY } from './strings';
import { setWeightMode, weightEntry } from './use-weight';
import { useKept } from '../lib/use-kept';
import type { WeightMode } from './weight';

const OPTIONS = Object.freeze([
  { value: 'off', label: WEIGHT_COPY.off },
  { value: 'only_me', label: WEIGHT_COPY.onlyMe },
] as const);

export function WeightChoice() {
  const { spacing } = useTokens();
  const { mode } = useKept(weightEntry);
  return (
    <Card>
      <View style={{ gap: spacing.space2 }}>
        <Text variant="title" level={5}>
          {WEIGHT_COPY.title}
        </Text>
        <Text level={4} tone="muted">
          {WEIGHT_COPY.detail}
        </Text>
        <SegmentedControl<WeightMode>
          options={OPTIONS}
          value={mode}
          onChange={(next) => void setWeightMode(next)}
          accessibilityLabel={WEIGHT_COPY.choiceLabel}
        />
        <WhoSees seen="you" />
      </View>
    </Card>
  );
}
