// The tab bar's other shape (the iPad standard, T3): from medium up the same places, in the same
// order, stand at the leading edge, each with its icon and its name. TabBar.tsx chooses the shape
// and hands over the same items and the same press. The chosen place stands up as a key and its
// icon and name change ink, so it is marked by more than colour. It stays while the keyboard is up,
// and scrolls where a short window cannot hold every place.

import type { LucideIcon } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStyle } from '../styles/theme';
import { Text } from '../ui/Text';
import { ICON_STROKE } from '../ui/paint';
import { TAB_LABEL_SCALING, tabInk, type TabBarChrome, type TabItem } from '../ui/tab-bar';
import { tabLabelLevel, tabPillPaint } from '../ui/tab-pill';
import { POINTER } from './pointer';
import { RAIL } from './rail';
import { useRailWidth } from './use-layout';

export type TabRailProps = Readonly<{
  items: readonly TabItem<LucideIcon>[];
  chrome: TabBarChrome;
  onPress: (item: TabItem<LucideIcon>) => void;
  onLongPress: (item: TabItem<LucideIcon>) => void;
}>;

type PlaceProps = Omit<TabRailProps, 'items'> & { readonly item: TabItem<LucideIcon> };

function RailPlace({ item, chrome, onPress, onLongPress }: PlaceProps) {
  const { tokens, roles } = useStyle();
  const { colours, radii, relief, depth } = tokens;
  const paint = tabPillPaint(tokens, tabInk(colours, true, roles.selectedTab));
  const { width } = useWindowDimensions();
  const Icon = item.icon;
  const key = item.selected
    ? { backgroundColor: relief.key, borderColor: colours.border, boxShadow: depth.key }
    : null;
  return (
    <Pressable
      onPress={() => onPress(item)}
      onLongPress={() => onLongPress(item)}
      accessibilityRole="tab"
      accessibilityLabel={item.label}
      accessibilityState={{ selected: item.selected }}
      style={[styles.place, { borderRadius: radii.card }, key]}
    >
      <Icon
        size={chrome.iconSize}
        color={item.selected ? paint.icon : tabInk(colours, false)}
        strokeWidth={ICON_STROKE}
      />
      <Text
        {...TAB_LABEL_SCALING}
        fit
        level={tabLabelLevel(width, chrome.labelLevel)}
        weight={item.selected ? chrome.labelWeight.selected : chrome.labelWeight.rest}
        tone={item.selected ? 'default' : 'muted'}
      >
        {item.label}
      </Text>
    </Pressable>
  );
}

export function TabRail({ items, chrome, onPress, onLongPress }: TabRailProps) {
  const { colours } = useStyle().tokens;
  const insets = useSafeAreaInsets();
  const width = useRailWidth(
    items.map((item) => item.label),
    chrome,
  );
  return (
    <View
      style={[
        styles.rail,
        {
          width,
          paddingLeft: insets.left,
          backgroundColor: colours.card,
          borderRightColor: colours.border,
        },
      ]}
    >
      <ScrollView
        contentContainerStyle={[
          styles.places,
          { paddingTop: insets.top + RAIL.gap, paddingBottom: insets.bottom + RAIL.gap },
        ]}
      >
        <View accessibilityRole="tablist" style={styles.list}>
          {items.map((item) => (
            <RailPlace
              key={item.key}
              item={item}
              chrome={chrome}
              onPress={onPress}
              onLongPress={onLongPress}
            />
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  rail: { borderRightWidth: 1 },
  places: { paddingHorizontal: RAIL.side },
  list: { gap: RAIL.gap },
  place: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: RAIL.iconGap,
    minHeight: RAIL.minHeight,
    paddingHorizontal: RAIL.paddingX,
    paddingVertical: RAIL.gap,
    borderWidth: 1,
    borderColor: 'transparent',
    ...POINTER,
  },
});
