// One day of a week in a list (PRD-004 US-401, US-402): the day's number large, its short name under
// it, then what is on. The week's days and the group's week are both lists of these. Read as one
// line by VoiceOver unless it holds a button of its own.

import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { dayNumber } from '../charts/day-strip';
import { weekdayName } from '../lib/calendar';
import { useRoles, useTokens } from '../styles/theme';
import { Text } from '../ui';
import { MIN_TOUCH } from '../ui/paint';

const NUMBER_LEVEL = 2;
const SHORT_NAME = 3;
const BAR = 3;

export type DayRowProps = Readonly<{
  date: string;
  /** What VoiceOver hears for the day's number and name; the rest of the row reads by itself. */
  says: string;
  children: ReactNode;
}>;

export function DayRow({ date, says, children }: DayRowProps) {
  const { spacing } = useTokens();
  const { session } = useRoles();
  return (
    <View style={[styles.row, { gap: spacing.space3 }]}>
      <View accessible accessibilityLabel={says} style={styles.day}>
        <Text variant="title" level={NUMBER_LEVEL}>
          {dayNumber(date)}
        </Text>
        <Text variant="eyebrow" tone="muted">
          {weekdayName(date).slice(0, SHORT_NAME)}
        </Text>
      </View>
      <View style={[styles.bar, { backgroundColor: session }]} />
      <View style={[styles.grow, { gap: spacing.space1 }]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: MIN_TOUCH },
  day: { alignItems: 'center', minWidth: MIN_TOUCH },
  bar: { width: BAR, alignSelf: 'stretch', borderRadius: BAR },
  grow: { flex: 1, minWidth: 0 },
});
