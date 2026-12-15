// The pint button on Today (C-08, C-09; US-115): "Thinking about a drink?" with who sees it ("Only
// you", asked of src/sharing like every other label, never written here), held at the foot of
// Today above the tab bar, so it is in reach without scrolling on the smallest phone. It opens the
// pint sheet.

import Beer from 'lucide-react-native/icons/beer';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useWhoSees } from '../sharing/use-who-sees';
import { useRoles, useTokens } from '../styles/theme';
import { WhoSees } from '../today/WhoSees';
import { Text } from '../ui';
import { PintSheet } from './PintSheet';
import { PINT_COPY } from './strings';

const ICON = 20;

export function PintBar() {
  const { colours, spacing } = useTokens();
  const { dry } = useRoles();
  const [open, setOpen] = useState(false);
  const seen = useWhoSees();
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
        <Beer size={ICON} color={dry} strokeWidth={2} />
        <Text level={3} weight={600} style={styles.grow}>
          {PINT_COPY.button}
        </Text>
        <WhoSees seen={seen('today.pint')} />
      </Pressable>
      <PintSheet visible={open} onClose={() => setOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  grow: { flex: 1 },
});
