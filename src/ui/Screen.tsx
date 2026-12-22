// A screen's frame: the safe area over the ground (--background), optionally scrolling so text at
// the accessibility sizes wraps and stays reachable (§4.6), and the status bar in the style's tone
// (expo-status-bar). From medium up its content is held to a readable width and centred (the iPad
// standard, T5); `width` says when it is a form, or a layout that takes all the room. Beside the
// rail it takes the bottom safe edge the tab bar would have kept. Compact draws as it always has.

import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { columnStyle, type ContentWidth } from '../layout/measures';
import { screenEdges } from '../layout/rail';
import { useRailRoom } from '../layout/rail-context';
import { useWidthClass } from '../layout/use-layout';
import { statusBarStyle } from '../styles/ground/ground';
import { useStyle } from '../styles/theme';
import type { SpaceName } from '../styles/tokens';

const DEFAULT_EDGES: readonly Edge[] = ['top', 'bottom', 'left', 'right'];

export type ScreenProps = {
  readonly children: ReactNode;
  readonly edges?: readonly Edge[];
  /** Scrolls the content (forms, settings, long states); off for screens that own a list. */
  readonly scroll?: boolean;
  readonly padding?: SpaceName;
  readonly style?: StyleProp<ViewStyle>;
  /** How wide the content gets from medium up; 'full' for a screen with its own columns. */
  readonly width?: ContentWidth;
};

export function Screen({
  children,
  edges = DEFAULT_EDGES,
  scroll = false,
  padding,
  style,
  width = 'reading',
}: ScreenProps) {
  const { tone, tokens } = useStyle();
  const { colours, spacing } = tokens;
  const inner = padding === undefined ? null : { padding: spacing[padding] };
  const column = columnStyle(useWidthClass(), width);
  const safe = screenEdges(edges, useRailRoom() > 0);
  return (
    <View style={[styles.screen, { backgroundColor: colours.background }]}>
      <StatusBar style={statusBarStyle(tone)} />
      <SafeAreaView edges={safe} style={[styles.screen, style]}>
        {scroll ? (
          <ScrollView
            contentContainerStyle={[styles.grow, inner, column]}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
        ) : (
          <View style={[styles.screen, inner, column]}>{children}</View>
        )}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  grow: { flexGrow: 1 },
});
