// The pint button on Today (C-08, C-09; US-115): "Thinking about a drink?" with who sees it ("Only
// you", asked of src/sharing like every other label, never written here), held at the foot of
// Today above the tab bar, so it is in reach without scrolling on the smallest phone. It opens the
// pint sheet, and so does the Pint button widget's link (link.ts), once. Docked there, it wears the
// docked depth (tokens/depth.ts: lifted in a dark look, none in a light).

import Beer from 'lucide-react-native/icons/beer';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useWhoSees } from '../sharing/use-who-sees';
import { useRoles, useTokens } from '../styles/theme';
import { WhoSees } from '../today/WhoSees';
import { Text } from '../ui';
import { opensPintSheet, PINT_SHEET_DONE } from './link';
import { PintSheet } from './PintSheet';
import { PINT_COPY } from './strings';

const ICON = 20;

export function PintBar() {
  const { colours, spacing, depth } = useTokens();
  const { dry } = useRoles();
  const [open, setOpen] = useState(false);
  const seen = useWhoSees();
  const router = useRouter();
  const asked = opensPintSheet(useLocalSearchParams());
  useEffect(() => {
    if (!asked) return;
    setOpen(true);
    router.setParams(PINT_SHEET_DONE);
  }, [asked, router]);
  return (
    <View
      style={{
        paddingHorizontal: spacing.space4,
        paddingVertical: spacing.space2,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: colours.border,
        backgroundColor: colours.background,
        boxShadow: depth.docked,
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
