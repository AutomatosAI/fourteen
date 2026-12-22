// The bar at the foot (PRD-008): the card's fill, a line and two round corners across its top, and
// a shadow that falls up the page, as the light is above it. It holds the tab bar's well, Today's
// drink key above it, a chat's message box, and the workout player's main key.

import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTokens } from '../styles/theme';

export type FootProps = {
  readonly children: ReactNode;
  readonly style?: StyleProp<ViewStyle>;
};

export function Foot({ children, style }: FootProps) {
  const { colours, depth, radii, spacing } = useTokens();
  return (
    <View
      style={[
        styles.foot,
        {
          backgroundColor: colours.card,
          borderTopColor: colours.border,
          borderTopLeftRadius: radii.card,
          borderTopRightRadius: radii.card,
          boxShadow: depth.docked,
          paddingTop: spacing.space3,
          paddingHorizontal: spacing.space4,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  foot: { borderTopWidth: 1, zIndex: 1 },
});
