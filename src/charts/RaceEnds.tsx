// The end of each line of a race (PRD-008): a small circle with the person's initial at the right of
// the chart, joined to their last point, so a line is told by a letter and not only by its colour.
// The person's own is filled. The same circle is the line's mark in the legend. Drawing only: the
// chart's own words say every name.

import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { Line } from 'react-native-svg';

import { useTokens } from '../styles/theme';
import { Text } from '../ui';
import { REACH, discSize, type PlacedEnd, type RaceEnd } from './race-ends-model';

const RING = 2;
const LEADER = 1.5;

/** The short lines from the last points to the circles, inside the chart's Svg. */
export function EndLeaders({ ends }: { readonly ends: readonly PlacedEnd[] }) {
  return (
    <>
      {ends.map((end) => (
        <Line
          key={end.key}
          x1={end.from.x}
          y1={end.from.y}
          x2={end.from.x + REACH}
          y2={end.y}
          stroke={end.colour}
          strokeWidth={LEADER}
        />
      ))}
    </>
  );
}

/** One circle with its initial. */
export function InitialDisc({ initial, colour, strong }: Omit<RaceEnd, 'key'>) {
  const { colours } = useTokens();
  const size = discSize(useWindowDimensions().fontScale);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.disc,
        { width: size, height: size, borderRadius: size / 2 },
        { borderColor: colour, backgroundColor: strong ? colour : colours.card },
      ]}
    >
      <Text
        level={6}
        weight={700}
        fit
        style={[styles.initial, strong ? { color: colours.accentForeground } : null]}
      >
        {initial}
      </Text>
    </View>
  );
}

/** The circles, laid over the Svg. */
export function EndDiscs({ ends }: { readonly ends: readonly PlacedEnd[] }) {
  const half = discSize(useWindowDimensions().fontScale) / 2;
  return (
    <>
      {ends.map((end) => (
        <View
          key={end.key}
          pointerEvents="none"
          style={[styles.placed, { left: end.from.x + REACH, top: end.y - half }]}
        >
          <InitialDisc initial={end.initial} colour={end.colour} strong={end.strong} />
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  placed: { position: 'absolute' },
  disc: {
    borderWidth: RING,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: { textAlign: 'center' },
});
