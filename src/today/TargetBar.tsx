// One of the group's two target bars (C-08 The group, C-20): its name, the server's done and target
// ("41 / 65"), and a row of segments lit in proportion (week-view.ts litSegments). A progress bar
// to VoiceOver and TalkBack, with its numbers. Optional words under it (C-20: "Target met").

import { StyleSheet, View } from 'react-native';

import { useRoles, useTokens } from '../styles/theme';
import { Text } from '../ui';
import type { Bar } from './schemas';
import { GROUP_TODAY_COPY } from './strings';
import { BAR_SEGMENTS, litSegments } from './week-view';

const NAME_LEVEL = 3;
const BAR_HEIGHT = 18;
const SEGMENT_GAP = 3;
const SEGMENT_RADIUS = 2;

export type TargetBarProps = {
  readonly name: string;
  readonly bar: Bar;
  /** Words under the bar (the season's end: met or not). */
  readonly note?: string;
};

export function TargetBar({ name, bar, note }: TargetBarProps) {
  const { colours, spacing } = useTokens();
  const { dotUnlit } = useRoles();
  const lit = litSegments(bar);
  const segments = Array.from({ length: BAR_SEGMENTS }, (_, index) => index < lit);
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
        style={[styles.bar, { gap: SEGMENT_GAP }]}
      >
        {segments.map((on, index) => (
          <View
            key={index}
            style={[styles.segment, { backgroundColor: on ? colours.accent : dotUnlit }]}
          />
        ))}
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
  bar: { flexDirection: 'row', height: BAR_HEIGHT },
  segment: { flex: 1, height: BAR_HEIGHT, borderRadius: SEGMENT_RADIUS },
});
