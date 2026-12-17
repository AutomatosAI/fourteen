// A bar chart (your weeks, steps a day, km a week, hours asleep a night): rounded bars from the
// foot, one colour, the marked bar (today, this week) drawn full and the rest a little quieter, with
// its label in bold too, so it is told by more than colour; an optional band behind (the two weeks
// before the season). A touch or a drag picks a bar; VoiceOver and TalkBack read the summary and
// move bar by bar. No animation. A missing figure is no bar, never a zero drawn as if read.

import { View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

import { useTokens } from '../styles/theme';
import { AxisWords, TickLines } from './Axis';
import { ChartBox } from './ChartBox';
import { yOf } from './geometry';
import { barModel, type BarModel } from './model';
import { CHART_COPY } from './strings';
import { pickHandlers, type Pick } from './use-pick';

const RADIUS = 4;
const QUIET_OPACITY = 0.6;
const BAND_OPACITY = 0.16;
const PICKED_RING = 1.5;

export type BarChartProps = Readonly<{
  values: readonly (number | null)[];
  labels: readonly string[];
  colour: string;
  height: number;
  marked?: number | null;
  fixedTop?: number;
  band?: Readonly<{ low: number; high: number; colour: string }> | null;
  tick?: (value: number) => string;
  pick: Pick;
  summary: string;
  picked: string | null;
  hint?: string;
}>;

function Band({ model, band }: { readonly model: BarModel; readonly band: BarChartProps['band'] }) {
  if (band == null) return null;
  const top = yOf(band.high, model.top, model.plot);
  const foot = yOf(band.low, model.top, model.plot);
  return (
    <Rect
      x={model.plot.left}
      y={top}
      width={model.plot.width}
      height={Math.max(foot - top, 1)}
      fill={band.colour}
      opacity={BAND_OPACITY}
    />
  );
}

function Drawn(props: BarChartProps & { readonly width: number }) {
  const { colours } = useTokens();
  const extra = props.band == null ? [] : [props.band.high];
  const model = barModel(
    props.values,
    { width: props.width, height: props.height },
    props.fixedTop,
    extra,
  );
  const marked = props.marked ?? null;
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={props.summary}
      accessibilityValue={props.picked === null ? undefined : { text: props.picked }}
      accessibilityHint={props.hint ?? CHART_COPY.adjustHint}
      {...pickHandlers(model.xs, props.pick)}
      style={{ width: props.width, height: props.height }}
    >
      <Svg width={props.width} height={props.height}>
        <Band model={model} band={props.band} />
        <TickLines ticks={model.ticks} plot={model.plot} />
        {model.bars.map((bar, index) =>
          props.values[index] === null || bar.height <= 0 ? null : (
            <Rect
              key={index}
              x={bar.x}
              y={bar.y}
              width={bar.width}
              height={bar.height}
              rx={Math.min(RADIUS, bar.width / 2)}
              fill={props.colour}
              opacity={marked === null || index === marked ? 1 : QUIET_OPACITY}
              stroke={index === props.pick.selected ? colours.foreground : undefined}
              strokeWidth={index === props.pick.selected ? PICKED_RING : 0}
            />
          ),
        )}
      </Svg>
      <AxisWords
        ticks={model.ticks}
        xs={model.xs}
        labels={props.labels}
        plot={model.plot}
        marked={props.pick.selected ?? marked}
        tick={props.tick}
      />
    </View>
  );
}

export function BarChart(props: BarChartProps) {
  return <ChartBox height={props.height}>{(width) => <Drawn {...props} width={width} />}</ChartBox>;
}
