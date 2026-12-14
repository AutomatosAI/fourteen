// The pint button on Today (C-08, C-09; US-115): "Thinking about a drink?" with "Only you", held at
// the foot of Today above the tab bar, so it is in reach without scrolling on the smallest phone.
// It opens the pint sheet.

import Beer from 'lucide-react-native/icons/beer';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTokens } from '../styles/theme';
import { Chip, Text } from '../ui';
import { PintSheet } from './PintSheet';
import { PINT_COPY } from './strings';

const ICON = 20;

export function PintBar() {
  const { colours, spacing } = useTokens();
  const [open, setOpen] = useState(false);
  return (
    <View
      style={{
        paddingHorizontal: spacing.space4,
        paddingVertical: spacing.space2,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: colours.border,
        backgroundColor: colours.background,
      }}
    >
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={PINT_COPY.button}
        style={[styles.row, { gap: spacing.space3, paddingVertical: spacing.space2 }]}
      >
        <Beer size={ICON} color={colours.accent} strokeWidth={2} />
        <Text level={3} weight={600} style={styles.grow}>
          {PINT_COPY.button}
        </Text>
        <Chip label={PINT_COPY.onlyYou} tone="accent" />
      </Pressable>
      <PintSheet visible={open} onClose={() => setOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  grow: { flex: 1 },
});
