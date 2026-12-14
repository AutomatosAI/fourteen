// A weight typed by hand (US-109): the season's starting value or today's, in kilograms, kept on
// this phone only. Shown when Health has none to give (or is not being read).

import { useState } from 'react';
import { View } from 'react-native';

import { useTokens } from '../styles/theme';
import { Button, Sheet, Text, TextField, useToast } from '../ui';
import { typedKg, typedProblem } from './percent';
import { WEIGHT_COPY } from './strings';
import { typeWeight } from './use-weight';

export type WeightSheetProps = {
  readonly which: 'start' | 'latest' | null;
  readonly onClose: () => void;
};

function Body({
  which,
  onClose,
}: {
  readonly which: 'start' | 'latest';
  readonly onClose: () => void;
}) {
  const { spacing } = useTokens();
  const toast = useToast();
  const [typed, setTyped] = useState('');
  const [tried, setTried] = useState(false);
  const problem = typedProblem(typed);
  const save = () => {
    setTried(true);
    const kg = typedKg(typed);
    if (kg === null) return;
    typeWeight(which, kg);
    toast.show(WEIGHT_COPY.saved);
    onClose();
  };
  return (
    <View style={{ gap: spacing.space4, padding: spacing.space4 }}>
      <Text variant="title" level={3} accessibilityRole="header">
        {which === 'start' ? WEIGHT_COPY.sheetStartTitle : WEIGHT_COPY.sheetLatestTitle}
      </Text>
      {which === 'start' ? (
        <Text level={4} tone="muted">
          {WEIGHT_COPY.noStartDetail}
        </Text>
      ) : null}
      <TextField
        label={WEIGHT_COPY.field}
        value={typed}
        onChangeText={setTyped}
        keyboardType="decimal-pad"
        helper={WEIGHT_COPY.fieldHelper}
        error={tried && problem !== null ? WEIGHT_COPY.problems[problem] : undefined}
        onSubmitEditing={save}
      />
      <Button label={WEIGHT_COPY.save} onPress={save} fullWidth />
    </View>
  );
}

export function WeightSheet({ which, onClose }: WeightSheetProps) {
  return (
    <Sheet visible={which !== null} onClose={onClose}>
      {which === null ? null : <Body which={which} onClose={onClose} />}
    </Sheet>
  );
}
