// A line chart (the season race, your weeks' totals, a resting heart rate): one thin line a series,
// the strong one (the person's own) drawn last and thicker with its points over a soft fill from its
// colour to clear (model.ts area; a race, whose lines end in initials, has none: RaceEnds.tsx), the rest quieter; a long line (a month of days) dots only its
// last point and any on its own (model.ts dotsOn); an optional band behind the lines (the two weeks before the season); a crown over each point named
// in `crowns`; a rule at the point picked. A touch or a drag picks the nearest point; VoiceOver and
// TalkBack read the summary and move point by point (use-pick.ts). No animation: what is drawn is
// the final state, so reduced motion is always kept. Colours come from the caller, from the tokens.

import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

import { CrownMark } from '../boards/CrownMark';
import { useTokens } from '../styles/theme';
import { AxisWords, TickLines } from './Axis';
import { ChartBox } from './ChartBox';
import { yOf } from './geometry';
import { dotsOn, lineModel, type LineModel } from './model';
import { discSize, endsRoom, placeEnds, type RaceEnd } from './race-ends-model';
import { EndDiscs, EndLeaders } from './RaceEnds';
import { SoftFill } from './SoftFill';
import { CHART_COPY } from './strings';
import { pickHandlers, type Pick } from './use-pick';

const STRONG = 4;
const QUIET = 1.5;
const QUIET_OPACITY = 0.55;
/** Up to this many lines, the others are drawn clearly, with their points; past it they would crowd. */
const FEW = 8;
const QUIET_OF_FEW = 2.5;
const DOT = 3.5;
const STRONG_DOT = 4.5;
const CROWN = 16;
const BAND_OPACITY = 0.16;

export type ChartLine = Readonly<{
  key: string;
  values: readonly (number | null)[];
  colour: string;
  strong: boolean;
  /** Drawn in a circle at the line's end (RaceEnds.tsx), when every line has one. */
  initial?: string;
}>;

export type LineChartProps = Readonly<{
  lines: readonly ChartLine[];
  labels: readonly string[];
  height: number;
  /** The axis's top unless a value passes it (14 for a week score). */
  fixedTop?: number;
  /** Each point (by index) that carries a crown, with the series that hold it. */
  crowns?: readonly Readonly<{ index: number; keys: readonly string[] }>[];
  band?: Readonly<{ low: number; high: number; colour: string }> | null;
  pick: Pick;
  /** The whole chart in words, and the point picked in words. */
  summary: string;
  picked: string | null;
  hint?: string;
}>;

function Band({
  model,
  band,
}: {
  readonly model: LineModel;
  readonly band: LineChartProps['band'];
}) {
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

function Dots({ model, line }: { readonly model: LineModel; readonly line: ChartLine }) {
  const points = model.lines.find((one) => one.key === line.key)?.points ?? [];
  return (
    <>
      {dotsOn(points).map((index) => (
        <Circle
          key={index}
          cx={points[index]?.x}
          cy={points[index]?.y}
          r={line.strong ? STRONG_DOT : DOT}
          fill={line.colour}
        />
      ))}
    </>
  );
}

function Lines({
  model,
  lines,
}: {
  readonly model: LineModel;
  readonly lines: readonly ChartLine[];
}) {
  const ordered = [...lines].sort((a, b) => Number(a.strong) - Number(b.strong));
  const few = lines.length <= FEW;
  const quiet = few
    ? { width: QUIET_OF_FEW, opacity: 1 }
    : { width: QUIET, opacity: QUIET_OPACITY };
  return (
    <>
      {ordered
        .filter((line) => line.strong && line.initial === undefined)
        .map((line) => (
          <SoftFill
            key={`${line.key}-fill`}
            d={model.lines.find((one) => one.key === line.key)?.area ?? ''}
            colour={line.colour}
            from={model.plot.top}
            to={model.plot.top + model.plot.height}
          />
        ))}
      {ordered.map((line) => {
        const drawn = model.lines.find((one) => one.key === line.key);
        if (drawn === undefined) return null;
        return (
          <Path
            key={line.key}
            d={drawn.d}
            stroke={line.colour}
            strokeWidth={line.strong ? STRONG : quiet.width}
            strokeOpacity={line.strong ? 1 : quiet.opacity}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        );
      })}
      {ordered
        .filter((line) => line.strong || few || model.xs.length === 1)
        .map((line) => (
          <Dots key={`${line.key}-dots`} model={model} line={line} />
        ))}
    </>
  );
}

function Crowns({
  model,
  crowns,
}: {
  readonly model: LineModel;
  readonly crowns: LineChartProps['crowns'];
}) {
  const placed = (crowns ?? []).flatMap((crown) =>
    crown.keys.flatMap((key) => {
      const point = model.lines.find((one) => one.key === key)?.points[crown.index] ?? null;
      return point === null ? [] : [{ key: `${key}-${crown.index}`, point }];
    }),
  );
  return (
    <>
      {placed.map(({ key, point }) => (
        <View
          key={key}
          pointerEvents="none"
          style={[styles.crown, { left: point.x - CROWN / 2, top: point.y - CROWN - DOT }]}
        >
          <CrownMark size={CROWN} />
        </View>
      ))}
    </>
  );
}

/** The circles at the lines' ends: only where every line has its initial. */
function endsOf(lines: readonly ChartLine[]): readonly RaceEnd[] {
  const ends = lines.flatMap(({ key, colour, strong, initial }) =>
    initial === undefined || initial === '' ? [] : [{ key, colour, strong, initial }],
  );
  return ends.length === lines.length ? ends : [];
}

function Drawn(props: LineChartProps & { readonly width: number }) {
  const { colours } = useTokens();
  const { fontScale } = useWindowDimensions();
  const values = props.lines.map((line) => ({ key: line.key, values: line.values }));
  const named = endsOf(props.lines);
  const model = lineModel(
    values,
    props.labels.length,
    {
      width: props.width,
      height: props.height,
      right: named.length === 0 ? undefined : endsRoom(fontScale),
    },
    props.fixedTop,
  );
  const ends = placeEnds(
    named,
    (key) => model.lines.find((one) => one.key === key)?.points.at(-1) ?? null,
    model.plot.top + model.plot.height,
    discSize(fontScale),
  );
  const rule = props.pick.selected === null ? null : (model.xs[props.pick.selected] ?? null);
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
        {rule === null ? null : (
          <Line
            x1={rule}
            x2={rule}
            y1={model.plot.top}
            y2={model.plot.top + model.plot.height}
            stroke={colours.mutedForeground}
            strokeWidth={1}
          />
        )}
        <EndLeaders ends={ends} />
        <Lines model={model} lines={props.lines} />
      </Svg>
      <AxisWords
        ticks={model.ticks}
        xs={model.xs}
        labels={props.labels}
        plot={model.plot}
        marked={props.pick.selected}
      />
      <EndDiscs ends={ends} />
      <Crowns model={model} crowns={props.crowns} />
    </View>
  );
}

export function LineChart(props: LineChartProps) {
  return <ChartBox height={props.height}>{(width) => <Drawn {...props} width={width} />}</ChartBox>;
}

const styles = StyleSheet.create({
  crown: { position: 'absolute' },
});
