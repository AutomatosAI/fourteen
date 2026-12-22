// A bar chart (your weeks, steps a day, km a week, hours asleep a night): rounded bars from the
// foot, one colour, the marked bar (today, this week) lit and the rest a little quieter, with its
// label in bold too, so it is told by more than colour. A bar with the room fills a trough as tall
// as the plot (PRD-008), the marked one wider, in a stronger line, with a glow; an optional band behind (the two weeks
// before the season). A touch or a drag picks a bar; VoiceOver and TalkBack read the summary and
// move bar by bar. No animation. A missing figure is no bar, never a zero drawn as if read.

import { View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

import { useRoles, useTokens } from '../styles/theme';
import { AxisWords, TickLines } from './Axis';
import { ChartBox } from './ChartBox';
import { yOf, type BarBox } from './geometry';
import { LampDefs, useLampPaint, type LampPaint } from './Lamps';
import { BAR_MOST, MARKED_MOST, WIDE_BAR, barModel, heldBar, type BarModel } from './model';
import { CHART_COPY } from './strings';
import { pickHandlers, type Pick } from './use-pick';

const RADIUS = 4;
const QUIET_OPACITY = 0.6;
const BAND_OPACITY = 0.16;
const PICKED_RING = 1.5;

/** A bar in its trough: the trough's corner, and the fill's room and corner inside it. */
const TROUGH = Object.freeze({ corner: 16, inset: 2.5, fillCorner: 13, least: 4 });
/** The marked bar's glow: how far past the bar it reaches, and how strong it is. */
const GLOW = Object.freeze({ reach: 3, corner: 16, strength: 0.22 });
const HALF_LINE = 0.5;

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

type BarProps = Readonly<{ bar: BarBox; paint: LampPaint; lit: boolean; picked: boolean }>;

/** A bar with no room for a trough: flat, in the chart's colour. */
function ThinBar({ bar, paint, lit, picked }: BarProps) {
  const { colours } = useTokens();
  return (
    <Rect
      {...bar}
      rx={Math.min(RADIUS, bar.width / 2)}
      fill={paint.colour}
      opacity={lit ? 1 : QUIET_OPACITY}
      stroke={picked ? colours.foreground : undefined}
      strokeWidth={picked ? PICKED_RING : 0}
    />
  );
}

/** The fill of a wide bar, inside its trough: lit with a glow, or the past week's flat colour. */
function Fill({ bar, paint, lit }: Omit<BarProps, 'picked'>) {
  const foot = bar.y + bar.height - TROUGH.inset;
  const top = Math.min(bar.y, foot - TROUGH.least);
  const at = { x: bar.x + TROUGH.inset, y: top };
  const size = { width: bar.width - TROUGH.inset * 2, height: foot - top };
  const roles = useRoles();
  const past = paint.colour === roles.session;
  const rx = Math.min(TROUGH.fillCorner, size.width / 2, size.height / 2);
  if (!lit) {
    const quiet = past
      ? { fill: paint.relief.pastWeek }
      : { fill: paint.colour, fillOpacity: QUIET_OPACITY };
    return <Rect {...at} {...size} rx={rx} {...quiet} />;
  }
  return (
    <>
      <Rect
        x={at.x - GLOW.reach}
        y={at.y - GLOW.reach}
        width={size.width + GLOW.reach * 2}
        height={size.height + GLOW.reach * 2}
        rx={Math.min(GLOW.corner, size.width / 2 + GLOW.reach, size.height / 2 + GLOW.reach)}
        fill={paint.colour}
        fillOpacity={GLOW.strength}
      />
      <Rect {...at} {...size} rx={rx} fill={paint.bar} />
    </>
  );
}

function WideBar({ plot, ...props }: BarProps & { readonly plot: BarModel['plot'] }) {
  const { bar, paint, lit, picked } = props;
  const { colours } = useTokens();
  const line = picked ? colours.foreground : lit ? paint.relief.edge : colours.border;
  return (
    <>
      <Rect
        x={bar.x + HALF_LINE}
        y={plot.top + HALF_LINE}
        width={bar.width - HALF_LINE * 2}
        height={plot.height - HALF_LINE * 2}
        rx={Math.min(TROUGH.corner, bar.width / 2)}
        fill={paint.trough}
        stroke={line}
        strokeWidth={picked ? PICKED_RING : 1}
      />
      {bar.height <= 0 ? null : <Fill {...props} />}
    </>
  );
}

function Bars({ model, paint, props }: BarsProps) {
  const marked = props.marked ?? null;
  // a band behind the bars is hidden by a trough: those charts keep their flat bars
  const wide = props.band == null && (model.bars[0]?.width ?? 0) >= WIDE_BAR;
  return (
    <>
      {model.bars.map((bar, index) => {
        if ((props.values[index] ?? null) === null) return null;
        const lit = marked === null || index === marked;
        const picked = index === props.pick.selected;
        const shared = { paint, lit, picked };
        if (wide) {
          const held = heldBar(bar, index === marked ? MARKED_MOST : BAR_MOST);
          return <WideBar key={index} {...shared} bar={held} plot={model.plot} />;
        }
        return bar.height <= 0 ? null : (
          <ThinBar key={index} {...shared} bar={heldBar(bar, BAR_MOST)} />
        );
      })}
    </>
  );
}

type BarsProps = Readonly<{ model: BarModel; paint: LampPaint; props: BarChartProps }>;

function Drawn(props: BarChartProps & { readonly width: number }) {
  const paint = useLampPaint(props.colour);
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
        <LampDefs paint={paint} />
        <Band model={model} band={props.band} />
        <TickLines ticks={model.ticks} plot={model.plot} />
        <Bars model={model} paint={paint} props={props} />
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
