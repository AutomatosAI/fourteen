// Me's drinks tile (PRD-002 US-208): "About 12 drinks not had. About €54 kept." over the season's
// dry days, "Only you". Off until the person answers, when the tile offers to set it up. Only for
// a person doing dry days.

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTokens } from '../styles/theme';
import { WhoSees } from '../today/WhoSees';
import { Button, Card, Text } from '../ui';
import { keptOf } from './drinks';
import { DrinksSheet } from './DrinksSheet';
import { DRINKS_COPY, moneyWords } from './strings';
import { useDrinks } from './use-drinks';

function KeptWords({ dryDays }: { readonly dryDays: number }) {
  const usual = useDrinks();
  if (usual === null) {
    return (
      <Text level={5} tone="muted">
        {DRINKS_COPY.rowOff}
      </Text>
    );
  }
  const kept = keptOf(usual, dryDays);
  return (
    <>
      <Text variant="title" level={4}>
        {DRINKS_COPY.notHad(kept.drinks)}
      </Text>
      <Text level={4} weight={600}>
        {DRINKS_COPY.kept(moneyWords(usual.currency, kept.money))}
      </Text>
      <Text level={5} tone="muted">
        {DRINKS_COPY.tileLabel}
      </Text>
    </>
  );
}

export function DrinksTile({ dryDays }: { readonly dryDays: number }) {
  const { spacing } = useTokens();
  const usual = useDrinks();
  const [open, setOpen] = useState(false);
  return (
    <Card style={styles.tile} padding="space4">
      <View style={{ gap: spacing.space1 }}>
        <Text level={5} weight={600}>
          {DRINKS_COPY.row}
        </Text>
        <KeptWords dryDays={dryDays} />
        <WhoSees seen="you" />
        <Button
          label={usual === null ? DRINKS_COPY.set : DRINKS_COPY.change}
          variant="outline"
          size="sm"
          onPress={() => setOpen(true)}
        />
      </View>
      <DrinksSheet visible={open} kept={usual} onClose={() => setOpen(false)} />
    </Card>
  );
}

const styles = StyleSheet.create({
  tile: { flexGrow: 1, flexBasis: '100%' },
});
