// One of the group's two target bars (C-08 The group, C-20): its name, the server's done and target
// ("41 / 65"), and a row of segments lit in proportion (week-view.ts litSegments). A progress bar
// to VoiceOver and TalkBack, with its numbers. Optional words under it (C-20: "Target met"). Lit
// in the look's colour for what it counts: sessions or dry days (tokens/fourteen-roles.ts).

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
  /** What the bar counts: its lit segments take that colour. */
  readonly counts: 'session' | 'dry';
  /** Words under the bar (the season's end: met or not). */
  readonly note?: string;
};

export function TargetBar({ name, bar, counts, note }: TargetBarProps) {
  const { spacing } = useTokens();
  const roles = useRoles();
  const { dotUnlit } = roles;
  const lit = roles[counts];
  const segments = Array.from({ length: BAR_SEGMENTS }, (_, index) => index < litSegments(bar));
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
          <View key={index} style={[styles.segment, { backgroundColor: on ? lit : dotUnlit }]} />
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
