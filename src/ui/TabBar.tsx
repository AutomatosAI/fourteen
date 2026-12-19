// The one tab bar (the app standard's rule 5.4, decision D3): drawn from the tokens, never the
// system's, and mounted as the router's own `tabBar` renderer (expo-router's Tabs, through
// src/shell/AppTabs.tsx), so the router still owns the tabs and their stacks. The app hands it its
// own list, already filtered, five at the most; how few is the app's to hold (tab-bar.ts has the
// whole contract). The selected place is a pill that holds its icon and its name, tinted in the
// selected-tab colour (tab-pill.ts: its fit on a 320 pt phone at the largest text, and its paint);
// every other place shows its icon. The selected one is marked by more than colour: the pill's
// shape and its name, in a heavier face. When the place changes the pill moves and grows on a
// spring (Reanimated's layout transition); under Reduce Motion it does not move, it is redrawn in
// place. Each tab is a "tab" to VoiceOver, named by its word whether or not the word is drawn, with
// its selected state, inside a "tablist", and at least the 44 pt touch target. The bar sits inside
// the safe area, wears the look's docked depth (tokens/depth.ts: lifted in a dark look), is not
// drawn while the keyboard is up, and grows taller with its words. Whether it is docked or floats,
// how a floating bar is inset, and every size are the chrome's (TabBarChrome: the app's, the
// template's TAB_BAR_CHROME when not given). Pressing a tab sends the router's own tab-press event,
// so pressing the selected one takes its stack back to its root. A listed tab the router has no
// route for is handed to the log as an error, and thrown in a development build. The logic is in
// tab-bar.ts and tab-pill.ts (pure, tested).

import type { Tabs } from 'expo-router';
import type { LucideIcon } from 'lucide-react-native';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { logger } from '../lib/logger';
import { useReduceMotion } from '../styles/provider/reduce-motion';
import { useStyle } from '../styles/theme';
import { Text } from './Text';
import { ICON_STROKE, MIN_TOUCH } from './paint';
import {
  TAB_BAR_CHROME,
  TAB_LABEL_SCALING,
  missingTabs,
  refuseMissingTabs,
  tabBarFrame,
  tabBarHidden,
  tabBarRule,
  tabInk,
  tabItems,
  tabMinHeight,
  tabPress,
  type TabBarChrome,
  type TabItem,
  type TabSpec,
} from './tab-bar';
import { TAB_PILL, TAB_PILL_SPRING, tabPillFit, tabPillPaint, type TabPillFit } from './tab-pill';
import { useKeyboardHeight } from './use-keyboard-height';
import { textRole } from './variants';

/** What the router hands the function given to its `tabBar`. */
type RouterTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

export type TabBarProps = Pick<RouterTabBarProps, 'state' | 'navigation'> & {
  /** The app's tabs, in order, already filtered: five at the most (tab-bar.ts TABS_MOST). */
  readonly tabs: readonly TabSpec<LucideIcon>[];
  /** The bar's shape and sizes; the template's docked bar when omitted. */
  readonly chrome?: TabBarChrome;
};

/**
 * How a fault in the list is made loud: an error to the app's log (which says nothing in a release
 * build, src/lib/logger.ts), and a thrown error in a development build.
 */
/** Every tab is at least the touch target wide. */
const MIN_TAB = MIN_TOUCH;

const FAULTS = Object.freeze({
  development: typeof __DEV__ !== 'undefined' && __DEV__,
  log: (message: string) => logger.error(message),
});

/** The pill's move and growth: a spring, off under Reduce Motion. */
const PILL_MOTION = LinearTransition.springify()
  .damping(TAB_PILL_SPRING.damping)
  .stiffness(TAB_PILL_SPRING.stiffness)
  .mass(TAB_PILL_SPRING.mass);

type TabButtonProps = {
  readonly item: TabItem<LucideIcon>;
  readonly chrome: TabBarChrome;
  readonly fit: TabPillFit;
  readonly still: boolean;
  readonly onPress: () => void;
  readonly onLongPress: () => void;
};

type PillProps = Pick<TabButtonProps, 'item' | 'chrome' | 'fit'>;

/** The tab's face: its icon, and on the selected one the pill round its icon and its name. It has
 * no motion of its own: the tab that holds it springs (TabButton), so one move, never two. */
function TabPill({ item, chrome, fit }: PillProps) {
  const { tokens, roles } = useStyle();
  const { colours, radii } = tokens;
  const Icon = item.icon;
  const pill = tabPillPaint(
    colours,
    tabInk(colours, true, roles.selectedTab),
    colours[chrome.ground],
  );
  const ink = item.selected ? pill.icon : tabInk(colours, false);
  const named = item.selected && fit.showLabel;
  return (
    <View
      style={[
        styles.pill,
        {
          backgroundColor: item.selected ? pill.fill : 'transparent',
          borderRadius: radii.full,
          maxWidth: fit.pillMaxWidth,
        },
      ]}
    >
      <Icon size={chrome.iconSize} color={ink} strokeWidth={ICON_STROKE} />
      {named ? (
        <Text
          {...TAB_LABEL_SCALING}
          fit
          level={chrome.labelLevel}
          weight={chrome.labelWeight.selected}
          style={{ color: pill.label, maxWidth: fit.labelMaxWidth }}
        >
          {item.label}
        </Text>
      ) : null}
    </View>
  );
}

function TabButton({ item, chrome, fit, still, onPress, onLongPress }: TabButtonProps) {
  return (
    <Animated.View
      layout={still ? undefined : PILL_MOTION}
      style={item.selected ? styles.selectedTab : styles.tab}
    >
      <Pressable
        onPress={onPress}
        onLongPress={onLongPress}
        accessibilityRole="tab"
        accessibilityLabel={item.label}
        accessibilityState={{ selected: item.selected }}
        style={[styles.press, { minHeight: tabMinHeight(chrome.minHeight) }]}
      >
        <TabPill item={item} chrome={chrome} fit={fit} />
      </Pressable>
    </Animated.View>
  );
}

/** The bar's width inside its padding, from the window: what the pill's fit is worked out on. */
function useBarFit(chrome: TabBarChrome, count: number): TabPillFit {
  const { tokens, edgeWidth } = useStyle();
  const { spacing, type } = tokens;
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const frame = tabBarFrame(chrome, insets.bottom);
  const inset = frame.inset === null ? 0 : spacing[frame.inset] * 2;
  const edges = frame.rule === 'around' ? edgeWidth * 2 : 0;
  const padding = insets.left + insets.right + spacing.space1 * 2;
  return tabPillFit({
    barWidth: width - inset - edges - padding,
    count,
    iconSize: chrome.iconSize,
    fontSize: type[textRole('body', chrome.labelLevel)].fontSize ?? 0,
    fontScale,
  });
}

/** The bar's own frame: its ground, rule, corner and depth, inside the safe area. */
function useBarStyle(chrome: TabBarChrome) {
  const { tokens, edgeWidth } = useStyle();
  const { colours, radii, spacing } = tokens;
  const insets = useSafeAreaInsets();
  const frame = tabBarFrame(chrome, insets.bottom);
  const inset = frame.inset === null ? 0 : spacing[frame.inset];
  return [
    styles.bar,
    tabBarRule(frame.rule, edgeWidth),
    {
      backgroundColor: colours[chrome.ground],
      borderColor: colours[chrome.rule],
      borderRadius: frame.radius === null ? 0 : radii[frame.radius],
      paddingBottom: frame.paddingBottom,
      paddingLeft: insets.left + spacing.space1,
      paddingRight: insets.right + spacing.space1,
      marginBottom: frame.marginBottom + inset,
      marginHorizontal: inset,
      boxShadow: tokens.depth.docked,
    },
  ];
}

export function TabBar({ tabs, chrome = TAB_BAR_CHROME, state, navigation }: TabBarProps) {
  const keyboard = useKeyboardHeight();
  const still = useReduceMotion();
  const fit = useBarFit(chrome, tabs.length);
  const barStyle = useBarStyle(chrome);
  refuseMissingTabs(missingTabs(tabs, state), FAULTS);
  if (tabBarHidden(keyboard)) return null;

  const press = (item: TabItem<LucideIcon>) => {
    const sent = tabPress(item, state.key);
    const event = navigation.emit({
      type: 'tabPress',
      target: sent.target,
      canPreventDefault: true,
      data: sent.data,
    });
    if (sent.jump !== null && !event.defaultPrevented) navigation.dispatch(sent.jump);
  };
  return (
    <View accessibilityRole="tablist" style={barStyle}>
      {tabItems(tabs, state).map((item) => (
        <TabButton
          key={item.key}
          item={item}
          chrome={chrome}
          fit={fit}
          still={still}
          onPress={() => press(item)}
          onLongPress={() => navigation.emit({ type: 'tabLongPress', target: item.key })}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row' },
  tab: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: MIN_TAB },
  selectedTab: { flexGrow: 0, flexShrink: 0, minWidth: MIN_TAB },
  // The touch area sits in the tab's own column (the view that springs): its height is its least
  // height, never a flex share. In a column with no set height `flex: 1` measures from 0, so the bar
  // kept room only for the home indicator and drew its tabs below the screen's edge, over the swipe
  // home (18 Dec 2026). It still fills the tab's width: a column stretches its children across.
  press: { alignItems: 'center', justifyContent: 'center' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: TAB_PILL.gap,
    minHeight: TAB_PILL.minHeight,
    paddingHorizontal: TAB_PILL.paddingX,
    overflow: 'hidden',
  },
});
