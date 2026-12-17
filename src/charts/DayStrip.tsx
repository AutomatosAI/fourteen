// A week as a strip of seven days: each day's letter, its mark (a small dot, a ring, a disc, or a
// disc in a ring: day-strip.ts) and its date, with today in a box of its own. A day that can be
// pressed is a button at least 44 pt tall, as wide as a seventh of the strip; one that cannot is
// read as text. Each day is read by its own words, today's said. Tokens only; no animation.

import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { useRoles, useTokens } from '../styles/theme';
import { Text } from '../ui';
import { MIN_TOUCH } from '../ui/paint';
import { dayNumber, type DayStripDay, type DayStripProps, type DayStripState } from './day-strip';

const MARK = 20;
const DISC_IN_RING = 10;
const SMALL = 6;
const RING = 2;
const PRESSED_OPACITY = 0.7;

const round = (size: number): ViewStyle => ({
  width: size,
  height: size,
  borderRadius: size / 2,
  alignItems: 'center',
  justifyContent: 'center',
});

function Mark({ state, colour }: { readonly state: DayStripState; readonly colour: string }) {
  const { dotUnlit } = useRoles();
  const ring = { ...round(MARK), borderWidth: RING, borderColor: colour };
  return (
    <View style={styles.mark}>
      {state === 'none' ? <View style={[round(SMALL), { backgroundColor: dotUnlit }]} /> : null}
      {state === 'planned' ? <View style={ring} /> : null}
      {state === 'done' ? <View style={[round(MARK), { backgroundColor: colour }]} /> : null}
      {state === 'several' ? (
        <View style={ring}>
          <View style={[round(DISC_IN_RING), { backgroundColor: colour }]} />
        </View>
      ) : null}
    </View>
  );
}

function Day({ day, colour }: { readonly day: DayStripDay; readonly colour: string }) {
  const { colours, radii, spacing } = useTokens();
  const { today } = useRoles();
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
      <Mark state={day.state} colour={colour} />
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
  mark: { height: MARK, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: PRESSED_OPACITY },
});
