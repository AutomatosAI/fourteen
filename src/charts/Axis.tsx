// A chart's quiet frame: a thin line at each y tick with its figure in the left gutter, and the x
// labels under the plot, each centred on its point. Small mono words in the muted ink; the line is
// the border colour. Hidden from VoiceOver and TalkBack: the chart's own label says the figures.

import { StyleSheet, View } from 'react-native';
import { Line } from 'react-native-svg';

import { useTokens } from '../styles/theme';
import { Text } from '../ui';
import { GUTTER, type Tick } from './model';
import type { Plot } from './geometry';

const LABEL_WIDTH = 44;
const LABEL_RISE = 8;
/** Clear of the figure 0 beside the foot. */
const LABEL_DROP = 10;
const HAIRLINE = 1;

/** The tick lines, inside the chart's Svg. */
export function TickLines({
  ticks,
  plot,
}: {
  readonly ticks: readonly Tick[];
  readonly plot: Plot;
}) {
  const { colours } = useTokens();
  return (
    <>
      {ticks.map((tick) => (
        <Line
          key={tick.value}
          x1={plot.left}
          x2={plot.left + plot.width}
          y1={tick.y}
          y2={tick.y}
          stroke={colours.border}
          strokeWidth={HAIRLINE}
        />
      ))}
    </>
  );
}

/** The tick figures and the x labels, laid over the Svg. */
export function AxisWords(props: {
  readonly ticks: readonly Tick[];
  readonly xs: readonly number[];
  readonly labels: readonly string[];
  readonly plot: Plot;
  readonly marked?: number | null;
  readonly tick?: (value: number) => string;
}) {
  const { ticks, xs, labels, plot, marked = null, tick = String } = props;
  const foot = plot.top + plot.height;
  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {ticks.map((one) => (
        <Text
          key={`y${one.value}`}
          variant="mono"
          tone="muted"
          numberOfLines={1}
          style={[styles.y, { top: one.y - LABEL_RISE, width: GUTTER.left - 4 }]}
        >
          {tick(one.value)}
        </Text>
      ))}
      {xs.map((x, index) => (
        <Text
          key={`x${index}`}
          variant="mono"
          tone={index === marked ? 'default' : 'muted'}
          weight={index === marked ? 700 : undefined}
          numberOfLines={1}
          style={[styles.x, { top: foot + LABEL_DROP, left: x - LABEL_WIDTH / 2 }]}
        >
          {labels[index] ?? ''}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  y: { position: 'absolute', left: 0, textAlign: 'right' },
  x: { position: 'absolute', width: LABEL_WIDTH, textAlign: 'center' },
});
