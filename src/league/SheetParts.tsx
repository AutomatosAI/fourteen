// What the league's sheets share: the padded column with its title, and the line that says why a
// change was refused, read out when it comes.

import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useTokens } from '../styles/theme';
import { Text, useAnnounce } from '../ui';

const TITLE_LEVEL = 3;
const LINE_LEVEL = 4;

export function SheetBody(props: { readonly title: string; readonly children: ReactNode }) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space4, padding: spacing.space4 }}>
      <Text variant="title" level={TITLE_LEVEL} accessibilityRole="header">
        {props.title}
      </Text>
      {props.children}
    </View>
  );
}

export function Problem({ words }: { readonly words: string | null }) {
  useAnnounce(words);
  if (words === null) return null;
  return (
    <Text level={LINE_LEVEL} tone="danger" accessibilityLiveRegion="polite">
      {words}
    </Text>
  );
}
