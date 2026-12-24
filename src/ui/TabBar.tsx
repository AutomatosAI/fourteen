// The one tab bar (the app standard's rule 5.4, decision D3): drawn from the tokens, never the
// system's, and mounted as the router's own `tabBar` renderer (expo-router's Tabs, through
// src/shell/AppTabs.tsx), so the router still owns the tabs and their stacks. The app hands it its
// own list, already filtered, five at the most; how few is the app's to hold (tab-bar.ts has the
// whole contract). The bar is docked at the foot (Foot.tsx) and its places sit in one well, as a part
// switch's do (PRD-008): the selected one stands up as a key that holds its icon and its name
// (tab-pill.ts: its fit on a 320 pt phone at the largest text, and its paint); every other place
// shows its icon. The selected one is marked by more than colour: the key and its name. When the
// place changes the key slides to it (SlidingKey.tsx); under Reduce Motion it is redrawn in place.
// Each tab is a "tab" to VoiceOver, named by its word whether or not the word is drawn, with its
// selected state, inside a "tablist", and at least the 44 pt touch target. The bar sits inside the
// safe area, is not drawn while the keyboard is up, and grows taller with its words. Where the place
// on screen holds a shelf above the tabs, the two are one bar (foot-shelf.ts). Pressing a tab sends the
// router's own tab-press event, so pressing the selected one takes its stack back to its root. A
// listed tab the router has no route for is handed to the log as an error, and thrown in a
// development build. The logic is in tab-bar.ts and tab-pill.ts (pure, tested).
//
// From medium up the same places stand at the leading edge instead (the iPad standard, T3:
// src/layout/TabRail.tsx): one component, two shapes, one list and one press.

import type { Tabs } from 'expo-router';
import type { LucideIcon } from 'lucide-react-native';
import type { ComponentProps, ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
  type ViewStyle,
} from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TabRail } from '../layout/TabRail';
import { POINTER } from '../layout/pointer';
import { useWidthClass } from '../layout/use-layout';
import { logger } from '../lib/logger';
import { useReduceMotion } from '../styles/provider/reduce-motion';
import { useStyle } from '../styles/theme';
import { Foot } from './Foot';
import { SlidingKey, usePartPlaces } from './SlidingKey';
import { Text } from './Text';
import { KEY_MOTION } from './key-motion';
import { ICON_STROKE, MIN_TOUCH } from './paint';
import {
  TAB_BAR_CHROME,
  TAB_LABEL_SCALING,
  missingTabs,
  refuseMissingTabs,
  tabBarFrame,
  tabBarHidden,
  tabInk,
  tabItems,
  tabMinHeight,
  tabPress,
  type TabBarChrome,
  type TabItem,
  type TabSpec,
} from './tab-bar';
import {
  TAB_PILL,
  TAB_WELL,
  tabBarSide,
  tabLabelLevel,
  tabPillFit,
  tabPillPaint,
  tabWellWidth,
  type TabPillFit,
} from './tab-pill';
import { useHasShelf } from './use-foot-shelf';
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

/** Every tab is at least the touch target wide. */
const MIN_TAB = MIN_TOUCH;

/**
 * How a fault in the list is made loud: an error to the app's log (which says nothing in a release
 * build, src/lib/logger.ts), and a thrown error in a development build.
 */
const FAULTS = Object.freeze({
  development: typeof __DEV__ !== 'undefined' && __DEV__,
  log: (message: string) => logger.error(message),
});

/** The places make room for the chosen one's name as its key slides; off under Reduce Motion. */
const PILL_MOTION = LinearTransition.duration(KEY_MOTION.slide);

type TabButtonProps = {
  readonly item: TabItem<LucideIcon>;
  readonly chrome: TabBarChrome;
  readonly fit: TabPillFit;
  readonly still: boolean;
  /** Tells the well where this place is, for its key. */
  readonly onPlace: (event: LayoutChangeEvent) => void;
  readonly onPress: () => void;
  readonly onLongPress: () => void;
};

type PillProps = Pick<TabButtonProps, 'item' | 'chrome' | 'fit'>;

/** The tab's face: its icon, and on the selected one its name. The key behind it is the well's. */
function TabPill({ item, chrome, fit }: PillProps) {
  const { tokens, roles } = useStyle();
  const { colours } = tokens;
  const { width } = useWindowDimensions();
  const Icon = item.icon;
  const pill = tabPillPaint(tokens, tabInk(colours, true, roles.selectedTab));
  const ink = item.selected ? pill.icon : tabInk(colours, false);
  const named = item.selected && fit.showLabel;
  return (
    <View style={[styles.pill, { maxWidth: fit.pillMaxWidth }]}>
      <Icon size={chrome.iconSize} color={ink} strokeWidth={ICON_STROKE} />
      {named ? (
        <Text
          {...TAB_LABEL_SCALING}
          fit
          level={tabLabelLevel(width, chrome.labelLevel)}
          weight={chrome.labelWeight.selected}
          style={{ color: pill.label, maxWidth: fit.labelMaxWidth }}
        >
          {item.label}
        </Text>
      ) : null}
    </View>
  );
}

function TabButton(props: TabButtonProps) {
  const { item, chrome, fit, still, onPlace, onPress, onLongPress } = props;
  const borderRadius = useStyle().tokens.radii.full;
  return (
    <Animated.View
      layout={still ? undefined : PILL_MOTION}
      onLayout={onPlace}
      style={item.selected ? styles.selectedTab : styles.tab}
    >
      <Pressable
        onPress={onPress}
        onLongPress={onLongPress}
        accessibilityRole="tab"
        accessibilityLabel={item.label}
        accessibilityState={{ selected: item.selected }}
        // the pointer's shape takes the corners of the view it is on
        style={[styles.press, { minHeight: tabMinHeight(chrome.minHeight), borderRadius }]}
      >
        <TabPill item={item} chrome={chrome} fit={fit} />
      </Pressable>
    </Animated.View>
  );
}

/** The room the places share, from the window: what the pill's fit is worked out on. */
function useBarFit(chrome: TabBarChrome, count: number): TabPillFit {
  const { type } = useStyle().tokens;
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const level = tabLabelLevel(width, chrome.labelLevel);
  return tabPillFit({
    barWidth: tabWellWidth(width, insets.left + insets.right),
    count,
    iconSize: chrome.iconSize,
    fontSize: type[textRole('body', level)].fontSize ?? 0,
    fontScale,
  });
}

/** The bar's own padding, inside the safe area. */
function useFootRoom(chrome: TabBarChrome) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const side = tabBarSide(width);
  const frame = tabBarFrame(chrome, insets.bottom);
  return {
    paddingLeft: insets.left + side,
    paddingRight: insets.right + side,
    paddingBottom: Math.max(frame.paddingBottom, TAB_WELL.foot),
  };
}

/**
 * The bar under the well: the Foot, which has no top of its own where the place on screen holds a
 * shelf above the tabs (foot-shelf.ts). One tree either way, so the places are never mounted again
 * as a shelf comes and goes: the key keeps sliding and VoiceOver keeps its place.
 */
function Ground({ shelf, room, children }: GroundProps) {
  const { colours } = useStyle().tokens;
  return (
    <View style={{ backgroundColor: shelf ? colours.card : colours.background }}>
      <Foot style={room} joined={shelf}>
        {children}
      </Foot>
    </View>
  );
}

type GroundProps = {
  readonly shelf: boolean;
  readonly room: ViewStyle;
  readonly children: ReactNode;
};

export function TabBar({ tabs, chrome = TAB_BAR_CHROME, state, navigation }: TabBarProps) {
  const keyboard = useKeyboardHeight();
  const railed = useWidthClass() !== 'compact';
  const still = useReduceMotion();
  const fit = useBarFit(chrome, tabs.length);
  const room = useFootRoom(chrome);
  const { tokens } = useStyle();
  const { places, place } = usePartPlaces();
  const items = tabItems(tabs, state);
  const open = items.find((item) => item.selected);
  const shelf = useHasShelf(open?.route ?? '');
  refuseMissingTabs(missingTabs(tabs, state), FAULTS);
  // the rail stays while the keyboard is up: it takes none of the field's height
  if (!railed && tabBarHidden(keyboard)) return null;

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
  const hold = (item: TabItem<LucideIcon>) =>
    navigation.emit({ type: 'tabLongPress', target: item.key });
  if (railed) return <TabRail items={items} chrome={chrome} onPress={press} onLongPress={hold} />;
  return (
    <Ground shelf={shelf} room={room}>
      <View
        accessibilityRole="tablist"
        style={[
          styles.well,
          {
            backgroundColor: tokens.relief.well,
            borderColor: tokens.colours.border,
            borderRadius: tokens.radii.full,
            boxShadow: tokens.depth.well,
          },
        ]}
      >
        <SlidingKey at={open === undefined ? undefined : places[open.key]} />
        {items.map((item) => (
          <TabButton
            key={item.key}
            item={item}
            chrome={chrome}
            fit={fit}
            still={still}
            onPlace={place(item.key)}
            onPress={() => press(item)}
            onLongPress={() => hold(item)}
          />
        ))}
      </View>
    </Ground>
  );
}

const styles = StyleSheet.create({
  well: { flexDirection: 'row', borderWidth: TAB_WELL.line, padding: TAB_WELL.inset },
  tab: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: MIN_TAB },
  selectedTab: { flexGrow: 0, flexShrink: 0, minWidth: MIN_TAB },
  // The touch area sits in the tab's own column (the view that springs): its height is its least
  // height, never a flex share. In a column with no set height `flex: 1` measures from 0, so the bar
  // kept room only for the home indicator and drew its tabs below the screen's edge, over the swipe
  // home (18 Dec 2026). It still fills the tab's width: a column stretches its children across.
  press: { alignItems: 'center', justifyContent: 'center', ...POINTER },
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
