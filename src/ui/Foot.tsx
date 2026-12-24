// The bar at the foot (PRD-008): the card's fill, a line and two round corners across its top, and
// a shadow that falls up the page, as the light is above it. It holds the tab bar's well, Today's
// drink key above it, a chat's message box, and the workout player's main key. Beside the rail
// there is no tab bar under it, so it reaches down over the home indicator itself (src/layout).

import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useFootDrop } from '../layout/use-foot-drop';
import { useTokens } from '../styles/theme';

const LINE = 1;

export type FootProps = {
  readonly children: ReactNode;
  readonly style?: StyleProp<ViewStyle>;
  /** It carries on below a shelf that has drawn the bar's top (foot-shelf.ts): it has none itself. */
  readonly joined?: boolean;
};

export function Foot({ children, style, joined = false }: FootProps) {
  const { colours, depth, radii, spacing } = useTokens();
  const drop = useFootDrop();
  return (
    <View
      style={[
        styles.foot,
        {
          backgroundColor: colours.card,
          borderTopColor: colours.border,
          borderTopWidth: joined ? 0 : LINE,
          borderTopLeftRadius: joined ? 0 : radii.card,
          borderTopRightRadius: joined ? 0 : radii.card,
          boxShadow: joined ? undefined : depth.docked,
          paddingTop: joined ? 0 : spacing.space3,
          paddingHorizontal: spacing.space4,
        },
        style,
        drop > 0 ? reachingDown(style, drop) : null,
      ]}
    >
      {children}
    </View>
  );
}

/** The same bar, its ground `drop` points further down and what it holds where it was. */
function reachingDown(style: StyleProp<ViewStyle>, drop: number): ViewStyle {
  const own = StyleSheet.flatten(style)?.paddingBottom;
  return { marginBottom: -drop, paddingBottom: (typeof own === 'number' ? own : 0) + drop };
}

const styles = StyleSheet.create({
  foot: { zIndex: 1 },
});
