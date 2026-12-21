// Who made a picture or wrote the steps, and its licence (PRD-004 US-414), or a library move's words
// (PRD-006): one small line under what it is for, always there, as the licence asks. A tap opens a
// sheet with the author, the licence's name and address and where it came from, all as text:
// nothing here opens anything else.

import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTokens } from '../styles/theme';
import { Button, Sheet, Text } from '../ui';
import { MIN_TOUCH } from '../ui/paint';
import type { Credit } from './schemas';
import { MOVES_COPY } from './strings';

const NOTE_LEVEL = 6;
const TITLE_LEVEL = 3;
const WORDS_LEVEL = 4;

export type MoveCreditProps = Readonly<{
  kind: 'picture' | 'steps' | 'words';
  credit: Credit;
  source: string;
}>;

const WORDS = {
  picture: {
    line: MOVES_COPY.pictureCredit,
    title: MOVES_COPY.pictureTitle,
    note: MOVES_COPY.unchanged,
  },
  steps: { line: MOVES_COPY.stepsCredit, title: MOVES_COPY.stepsTitle, note: MOVES_COPY.asText },
  words: { line: MOVES_COPY.wordsCredit, title: MOVES_COPY.wordsTitle, note: MOVES_COPY.asText },
} as const;

function Fact({ label, lines }: Readonly<{ label: string; lines: readonly string[] }>) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space1 }}>
      <Text variant="eyebrow" tone="muted">
        {label}
      </Text>
      {lines.map((line) => (
        <Text key={line} level={WORDS_LEVEL} selectable>
          {line}
        </Text>
      ))}
    </View>
  );
}

export function MoveCredit({ kind, credit, source }: MoveCreditProps) {
  const { spacing } = useTokens();
  const [open, setOpen] = useState(false);
  const words = WORDS[kind];
  const line = words.line(credit.author, credit.licence);
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={line}
        accessibilityHint={MOVES_COPY.creditHint}
        style={styles.line}
      >
        <Text level={NOTE_LEVEL} tone="muted">
          {line}
        </Text>
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)}>
        <View style={{ gap: spacing.space4 }}>
          <Text variant="title" level={TITLE_LEVEL} accessibilityRole="header">
            {words.title}
          </Text>
          <Fact label={MOVES_COPY.madeBy} lines={[credit.author]} />
          <Fact label={MOVES_COPY.licence} lines={[credit.licence, credit.licenceUrl]} />
          <Fact label={MOVES_COPY.source} lines={[source]} />
          <Text level={NOTE_LEVEL} tone="muted">
            {words.note}
          </Text>
          <Button label={MOVES_COPY.close} onPress={() => setOpen(false)} fullWidth />
        </View>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  line: { minHeight: MIN_TOUCH, justifyContent: 'center' },
});
