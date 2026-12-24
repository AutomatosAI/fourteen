// A usual week (PRD-002 US-208): drinks a week and what one costs, with the money sign, kept on
// this phone only. Saving turns the tile on; "Clear it" turns it off in one tap.

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTokens } from '../styles/theme';
import { Button, Pill, Sheet, Text, TextField, useToast } from '../ui';
import {
  CURRENCIES,
  costText,
  typedCost,
  typedPerWeek,
  type Currency,
  type Drinks,
} from './drinks';
import { DRINKS_COPY } from './strings';
import { clearDrinks, keepUsualWeek } from './use-drinks';

type BodyProps = Readonly<{ kept: Drinks; onClose: () => void }>;

function Body({ kept, onClose }: BodyProps) {
  const { spacing } = useTokens();
  const toast = useToast();
  const [perWeek, setPerWeek] = useState(kept === null ? '' : String(kept.perWeek));
  const [cost, setCost] = useState(kept === null ? '' : costText(kept.cost));
  const [currency, setCurrency] = useState<Currency>(kept?.currency ?? CURRENCIES[0]);
  const [tried, setTried] = useState(false);
  const count = typedPerWeek(perWeek);
  const each = typedCost(cost);
  const save = () => {
    setTried(true);
    if (count === null || each === null) return;
    keepUsualWeek({ perWeek: count, cost: each, currency });
    toast.show(DRINKS_COPY.saved);
    onClose();
  };
  const clear = () => {
    clearDrinks();
    toast.show(DRINKS_COPY.cleared);
    onClose();
  };
  return (
    <View style={{ gap: spacing.space4, padding: spacing.space4 }}>
      <Text variant="title" level={3} accessibilityRole="header">
        {DRINKS_COPY.title}
      </Text>
      <Text level={4} tone="muted">
        {DRINKS_COPY.lead}
      </Text>
      <TextField
        label={DRINKS_COPY.perWeek}
        value={perWeek}
        onChangeText={setPerWeek}
        keyboardType="number-pad"
        helper={DRINKS_COPY.perWeekHelper}
        error={tried && count === null ? DRINKS_COPY.perWeekProblem : undefined}
        onSubmitEditing={save}
      />
      <Text variant="eyebrow">{DRINKS_COPY.currency}</Text>
      <View style={[styles.row, { gap: spacing.space2 }]}>
        {CURRENCIES.map((sign) => (
          <Pill
            key={sign}
            label={sign}
            selected={currency === sign}
            onPress={() => setCurrency(sign)}
          />
        ))}
      </View>
      <TextField
        label={DRINKS_COPY.cost}
        value={cost}
        onChangeText={setCost}
        keyboardType="decimal-pad"
        helper={DRINKS_COPY.costHelper}
        error={tried && each === null ? DRINKS_COPY.costProblem : undefined}
        onSubmitEditing={save}
      />
      <Button label={DRINKS_COPY.save} onPress={save} fullWidth />
      {kept === null ? null : (
        <Button label={DRINKS_COPY.clear} variant="ghost" onPress={clear} fullWidth />
      )}
    </View>
  );
}

export function DrinksSheet({
  visible,
  kept,
  onClose,
}: Readonly<BodyProps & { visible: boolean }>) {
  return (
    <Sheet visible={visible} onClose={onClose}>
      {visible ? <Body kept={kept} onClose={onClose} /> : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap' },
});
