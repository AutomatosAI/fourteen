// Me's weight tile (C-15 "−1.8% Weight since 1 Jan · Only you"): the person's own change since the
// season's start, worked out on the phone. With "Only me" and a value missing, the tile offers to
// type it (the starting value, or today's when Health has none). Nothing is drawn with "Off".

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { HereOnly } from '../layout/HereOnly';
import { useTokens } from '../styles/theme';
import { WhoSees } from '../today/WhoSees';
import { Button, Card, Text } from '../ui';
import { percentFor, percentWords, sinceWords } from './percent';
import { WEIGHT_COPY } from './strings';
import { useWeight } from './use-weight';
import { WeightSheet } from './WeightSheet';
import { startOf, type WeightState } from './weight';

type Missing = 'start' | 'latest' | null;

function missingOf(weight: WeightState, seasonStartsOn: string): Missing {
  if (startOf(weight, seasonStartsOn) === null) return 'start';
  return weight.latest === null ? 'latest' : null;
}

function buttonWords(missing: Missing): string {
  if (missing === 'start') return WEIGHT_COPY.noStart;
  return missing === 'latest' ? WEIGHT_COPY.noLatest : WEIGHT_COPY.update;
}

export function WeightTile({ seasonStartsOn }: { readonly seasonStartsOn: string }) {
  const { spacing } = useTokens();
  const weight = useWeight(seasonStartsOn);
  const [typing, setTyping] = useState<'start' | 'latest' | null>(null);
  if (weight.mode === 'off') return null;
  const change = percentFor(weight, seasonStartsOn);
  const missing = missingOf(weight, seasonStartsOn);
  return (
    <Card style={styles.tile} padding="space4">
      <View style={{ gap: spacing.space1 }}>
        {change === null ? null : (
          <Text variant="title" level={3}>
            {percentWords(change)}
          </Text>
        )}
        <Text level={5} weight={600}>
          {sinceWords(seasonStartsOn)}
        </Text>
        <WhoSees seen="you" />
        <HereOnly />
        {missing === null && weight.latest?.source !== 'typed' ? null : (
          <Button
            label={buttonWords(missing)}
            variant="outline"
            size="sm"
            onPress={() => setTyping(missing ?? 'latest')}
          />
        )}
      </View>
      <WeightSheet which={typing} seasonStartsOn={seasonStartsOn} onClose={() => setTyping(null)} />
    </Card>
  );
}

const styles = StyleSheet.create({
  tile: { flexGrow: 1, flexBasis: '45%' },
});
