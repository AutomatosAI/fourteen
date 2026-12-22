// A chart's key: each colour with its words and its own shape (a dot, a square, a ring, a line), so
// what a colour means is never told by the colour alone. Drawing and words; the shapes are hidden
// from VoiceOver and TalkBack, the words are read.

import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Rect } from 'react-native-svg';

import { useTokens } from '../styles/theme';
import { Text } from '../ui';
import { InitialDisc } from './RaceEnds';

const MARK = 12;
const HALF = MARK / 2;
const RING = 2;

export type LegendShape = 'dot' | 'square' | 'ring' | 'line';
export type LegendItem = Readonly<{
  label: string;
  colour: string;
  shape: LegendShape;
  /** A race line's initial: its circle is drawn in place of the shape, filled for the person's own. */
  initial?: string;
}>;

function Mark({ shape, colour }: { readonly shape: LegendShape; readonly colour: string }) {
  return (
    <Svg
      width={MARK}
      height={MARK}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {shape === 'dot' ? <Circle cx={HALF} cy={HALF} r={HALF} fill={colour} /> : null}
      {shape === 'square' ? (
        <Rect x={0} y={0} width={MARK} height={MARK} rx={2} fill={colour} />
      ) : null}
      {shape === 'ring' ? (
        <Circle
          cx={HALF}
          cy={HALF}
          r={HALF - RING / 2}
          stroke={colour}
          strokeWidth={RING}
          fill="none"
        />
      ) : null}
      {shape === 'line' ? (
        <Line
          x1={0}
          x2={MARK}
          y1={HALF}
          y2={HALF}
          stroke={colour}
          strokeWidth={3}
          strokeLinecap="round"
        />
      ) : null}
    </Svg>
  );
}

export function Legend({ items }: { readonly items: readonly LegendItem[] }) {
  const { spacing } = useTokens();
  return (
    <View style={[styles.row, { gap: spacing.space3 }]}>
      {items.map((item) => (
        <View key={item.label} style={[styles.item, { gap: spacing.space1 }]}>
          {item.initial === undefined || item.initial === '' ? (
            <Mark shape={item.shape} colour={item.colour} />
          ) : (
            <InitialDisc
              initial={item.initial}
              colour={item.colour}
              strong={item.shape === 'line'}
            />
          )}
          <Text variant="mono" tone="muted">
            {item.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap' },
  item: { flexDirection: 'row', alignItems: 'center' },
});
