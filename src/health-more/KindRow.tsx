// One kind's row on Me's "From Apple Health" card (US-210): never asked, the plain explanation and
// a button that shows the system's prompt for that kind alone (app standard 7.3: the app's words
// first); then its figures with their chart (charts.ts), or a calm line when the store has none or
// does not allow it.

import { useState } from 'react';
import { View } from 'react-native';

import type { Period } from '../charts/periods';
import type { HealthSource, MoreKind } from '../health/types';
import { useTokens } from '../styles/theme';
import { Button, Text, useToast } from '../ui';
import { chartOf } from './charts';
import { KindChart } from './KindChart';
import type { Reading } from './reading';
import { KIND_COPY, MORE_COPY } from './strings';
import { askKind } from './use-health-more';
import { foundLines } from './words';

const LINE_LEVEL = 4;
const NOTE_LEVEL = 5;

function AskRow({ kind, store }: { readonly kind: MoreKind; readonly store: string }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const onAllow = async () => {
    setBusy(true);
    const answer = await askKind(kind);
    setBusy(false);
    if (answer === 'failed') toast.show(MORE_COPY.promptFailed(store));
    if (answer === 'refused') toast.show(MORE_COPY.refused(store));
  };
  return (
    <>
      <Text level={NOTE_LEVEL} tone="muted">
        {KIND_COPY[kind].ask(store)}
      </Text>
      <Button
        label={KIND_COPY[kind].allow}
        variant="outline"
        size="sm"
        busy={busy}
        onPress={() => void onAllow()}
      />
    </>
  );
}

function Calm({ words }: { readonly words: string }) {
  return (
    <Text level={NOTE_LEVEL} tone="muted">
      {words}
    </Text>
  );
}

function Body(props: {
  readonly kind: MoreKind;
  readonly period: Period;
  readonly reading: Reading;
  readonly store: string;
  readonly source: HealthSource;
}) {
  const { kind, period, reading, store, source } = props;
  if (reading.state === 'ask') return <AskRow kind={kind} store={store} />;
  if (reading.state === 'reading') return <Calm words={MORE_COPY.reading} />;
  if (reading.state === 'refused') return <Calm words={MORE_COPY.refused(store)} />;
  const lines = reading.state === 'found' ? foundLines(reading.found) : [];
  if (lines.length === 0) {
    const hint = source === 'apple' ? ` ${MORE_COPY.appleHint}` : '';
    return <Calm words={`${KIND_COPY[kind].none(store)}${hint}`} />;
  }
  const chart = reading.state === 'found' ? chartOf(reading.found, period) : null;
  return (
    <>
      {lines.map((line) => (
        <Text key={line} level={LINE_LEVEL}>
          {line}
        </Text>
      ))}
      {chart === null ? null : <KindChart key={period} kind={kind} chart={chart} />}
    </>
  );
}

export function KindRow(props: {
  readonly kind: MoreKind;
  readonly period: Period;
  readonly reading: Reading;
  readonly store: string;
  readonly source: HealthSource;
}) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space1 }}>
      <Text level={LINE_LEVEL} weight={600} accessibilityRole="header">
        {KIND_COPY[props.kind].title}
      </Text>
      <Body {...props} />
    </View>
  );
}
