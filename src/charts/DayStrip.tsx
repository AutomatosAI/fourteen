// A week as a strip of seven days: each day's letter, its mark (a small hole, a ring, a lamp, or
// a lamp in a ring: DayMark.tsx) and its date, with today in a box of its own. A day that can be
// pressed is a button at least 44 pt tall, as wide as a seventh of the strip; one that cannot is
// read as text. Each day is read by its own words, today's said. Tokens only; no animation.

import { Pressable, StyleSheet, View } from 'react-native';

import { useRoles, useTokens } from '../styles/theme';
import { Text } from '../ui';
import { MIN_TOUCH } from '../ui/paint';
import { DAY_MARK, DayMark, type DayMarkKind } from './DayMark';
import { dayNumber, type DayStripDay, type DayStripProps, type DayStripState } from './day-strip';

const RING = 2;
const PRESSED_OPACITY = 0.7;

/** Each state's mark: nothing, planned, done, more than one; a day it cannot be has none. */
const MARKS: Readonly<Record<DayStripState, DayMarkKind | null>> = Object.freeze({
  none: 'hole',
  planned: 'ring',
  done: 'lamp',
  several: 'lampInRing',
  off: null,
});

function Day({ day, colour }: { readonly day: DayStripDay; readonly colour: string }) {
  const { colours, radii, spacing } = useTokens();
  const { today } = useRoles();
  const mark = MARKS[day.state];
  const box = {
    borderRadius: radii.segment,
    paddingVertical: spacing.space2,
    gap: spacing.space1,
    // today's box takes the room every other day leaves round itself, so no day moves
    ...(day.today ? { borderWidth: RING, borderColor: today } : { margin: RING }),
    backgroundColor: day.selected === true ? colours.secondary : undefined,
  };
  const words = (
    <>
      <Text variant="mono" tone={day.today ? 'default' : 'muted'}>
        {day.label}
      </Text>
      <View style={styles.mark}>
        {mark === null ? null : <DayMark kind={mark} colour={colour} />}
      </View>
      <Text level={5} weight={day.today ? 700 : 500} tone={day.today ? 'default' : 'muted'}>
        {dayNumber(day.date)}
      </Text>
    </>
  );
  if (day.onPress === undefined) {
    return (
      <View accessible accessibilityLabel={day.says} style={[styles.day, box]}>
        {words}
      </View>
    );
  }
  return (
    <Pressable
      onPress={day.onPress}
      accessibilityRole="button"
      accessibilityLabel={day.says}
      accessibilityState={{ selected: day.selected === true }}
      style={({ pressed }) => [styles.day, box, pressed ? styles.pressed : null]}
    >
      {words}
    </Pressable>
  );
}

export function DayStrip({ days, accessibilityLabel, colour }: DayStripProps) {
  const { session } = useRoles();
  return (
    <View accessibilityLabel={accessibilityLabel} style={styles.strip}>
      {days.map((day) => (
        <Day key={day.date} day={day} colour={colour ?? session} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row' },
  day: {
    flex: 1,
    minHeight: MIN_TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mark: { height: DAY_MARK, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: PRESSED_OPACITY },
});
