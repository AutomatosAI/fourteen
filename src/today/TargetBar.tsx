// One of the group's two target bars (C-08 The group, C-20): its name, the server's done and target
// ("41 / 65"), and a row of segments lit in proportion (week-view.ts litSegments). A progress bar
// to VoiceOver and TalkBack, with its numbers. Optional words under it (C-20: "Target met"). Lit
// in the look's colour for what it counts: sessions or dry days (tokens/fourteen-roles.ts).

import { StyleSheet, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

import { ChartBox } from '../charts/ChartBox';
import { LampDefs, useLampPaint } from '../charts/Lamps';
import { BAR_GLOW } from '../charts/lamps-model';
import { useFirstSeen } from '../charts/use-first-seen';
import { useRoles, useTokens } from '../styles/theme';
import { Text } from '../ui';
import type { Bar } from './schemas';
import { GROUP_TODAY_COPY } from './strings';
import { BAR_SEGMENTS, litSegments } from './week-view';

const NAME_LEVEL = 3;
const BAR_HEIGHT = 18;
const SEGMENT_GAP = 3;
const SEGMENT_RADIUS = 2.5;
const GLOW_RADIUS = 6;
const LINE = 1;

type SegmentsProps = Readonly<{ lit: number; counts: 'session' | 'dry' }>;

/** The bar's parts: a lamp for each part counted, a hole for each still to come. */
function Drawn({ lit, counts, width }: SegmentsProps & { readonly width: number }) {
  const paint = useLampPaint(useRoles()[counts]);
  const each = (width - SEGMENT_GAP * (BAR_SEGMENTS - 1)) / BAR_SEGMENTS;
  const at = (index: number) => index * (each + SEGMENT_GAP);
  const whole = { width: width + BAR_GLOW * 2, height: BAR_HEIGHT + BAR_GLOW * 2 };
  return (
    <Svg
      {...whole}
      viewBox={`${-BAR_GLOW} ${-BAR_GLOW} ${whole.width} ${whole.height}`}
      style={{ margin: -BAR_GLOW }}
    >
      <LampDefs paint={paint} />
      {lit === 0 ? null : (
        <Rect
          x={-BAR_GLOW}
          y={-BAR_GLOW}
          width={at(lit - 1) + each + BAR_GLOW * 2}
          height={whole.height}
          rx={GLOW_RADIUS}
          fill={paint.colour}
          fillOpacity={paint.spec.barGlow}
        />
      )}
      {Array.from({ length: BAR_SEGMENTS }, (_, index) =>
        index < lit ? (
          <Rect
            key={index}
            x={at(index)}
            y={0}
            width={each}
            height={BAR_HEIGHT}
            rx={SEGMENT_RADIUS}
            fill={paint.bar}
          />
        ) : (
          <Rect
            key={index}
            x={at(index) + LINE / 2}
            y={LINE / 2}
            width={each - LINE}
            height={BAR_HEIGHT - LINE}
            rx={SEGMENT_RADIUS}
            fill={paint.trough}
            stroke={paint.troughLip}
            strokeWidth={LINE}
          />
        ),
      )}
    </Svg>
  );
}

function Segments({ lit, counts }: SegmentsProps) {
  const { ref, filled } = useFirstSeen(`target-${counts}`);
  return (
    <View ref={ref} collapsable={false}>
      <ChartBox height={BAR_HEIGHT}>
        {(width) => <Drawn lit={Math.round(lit * filled)} counts={counts} width={width} />}
      </ChartBox>
    </View>
  );
}

export type TargetBarProps = {
  readonly name: string;
  readonly bar: Bar;
  /** What the bar counts: its lit segments take that colour. */
  readonly counts: 'session' | 'dry';
  /** Words under the bar (the season's end: met or not). */
  readonly note?: string;
};

export function TargetBar({ name, bar, counts, note }: TargetBarProps) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space2 }}>
      <View style={[styles.head, { gap: spacing.space3 }]}>
        <Text level={NAME_LEVEL} weight={600}>
          {name}
        </Text>
        <Text variant="title" level={4}>
          {`${bar.done} `}
          <Text variant="title" level={4} tone="muted">
            {GROUP_TODAY_COPY.barOf(bar.target)}
          </Text>
        </Text>
      </View>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={GROUP_TODAY_COPY.barLabel(name, bar.done, bar.target)}
        accessibilityValue={{ min: 0, max: bar.target, now: Math.min(bar.done, bar.target) }}
      >
        <Segments lit={litSegments(bar)} counts={counts} />
      </View>
      {note === undefined ? null : (
        <Text level={5} tone="muted">
          {note}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
});
