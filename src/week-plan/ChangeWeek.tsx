// Changing the week before keeping it (PRD-004 US-401): the strip's days are buttons; a free day
// tapped gains a session, a planned one opens under the strip to say when and what, to move it to a
// free day or to take it out. Nothing is sent until "Save my week"; with every day taken out of a
// week that was kept, the button takes the week back.

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { DayStrip } from '../charts/DayStrip';
import { weekdayName } from '../lib/calendar';
import { PART_WORDS } from '../plans/strings';
import { useTokens } from '../styles/theme';
import { CHECK_IN_TYPES, PLAN_PARTS } from '../today/schemas';
import { CHECK_IN_COPY } from '../today/strings';
import { Button, Pill, SegmentedControl, Text } from '../ui';
import {
  dayOn,
  freeDays,
  withMove,
  withNewDay,
  withoutDay,
  withPart,
  withType,
} from './plan-draft';
import type { PlannedDay } from './schemas';
import { WEEK_PLAN_COPY } from './strings';
import { daysAhead } from './week';
import { stripDays } from './words';

const PARTS = PLAN_PARTS.map((value) => ({ value, label: PART_WORDS[value] }));

type Days = readonly PlannedDay[];

function Pills({ children }: { readonly children: React.ReactNode }) {
  const { spacing } = useTokens();
  return <View style={[styles.wrap, { gap: spacing.space2 }]}>{children}</View>;
}

/** The day picked: when, what, where to, or out. */
function OneDay({ day, days, ahead, onChange, onMoved }: OneDayProps) {
  const { spacing } = useTokens();
  const name = weekdayName(day.date);
  const free = freeDays(days, ahead);
  return (
    <View style={{ gap: spacing.space3 }}>
      <Text variant="title" level={4} accessibilityRole="header">
        {name}
      </Text>
      <Text variant="eyebrow">{WEEK_PLAN_COPY.when}</Text>
      <SegmentedControl
        options={PARTS}
        value={day.part}
        onChange={(part) => onChange(withPart(days, day.date, part))}
        accessibilityLabel={WEEK_PLAN_COPY.whenLabel(name)}
      />
      <Text variant="eyebrow">{WEEK_PLAN_COPY.what}</Text>
      <Pills>
        <Pill
          label={WEEK_PLAN_COPY.anything}
          selected={day.type === null}
          onPress={() => onChange(withType(days, day.date, null))}
        />
        {CHECK_IN_TYPES.map((type) => (
          <Pill
            key={type}
            label={CHECK_IN_COPY.types[type]}
            selected={day.type === type}
            onPress={() => onChange(withType(days, day.date, type))}
          />
        ))}
      </Pills>
      {free.length === 0 ? null : (
        <>
          <Text variant="eyebrow">{WEEK_PLAN_COPY.moveTo}</Text>
          <Pills>
            {free.map((date) => (
              <Pill
                key={date}
                label={weekdayName(date)}
                selected={false}
                onPress={() => {
                  onChange(withMove(days, day.date, date));
                  onMoved(date);
                }}
              />
            ))}
          </Pills>
        </>
      )}
      <Button
        label={WEEK_PLAN_COPY.drop}
        variant="outline"
        onPress={() => onChange(withoutDay(days, day.date))}
        fullWidth
      />
    </View>
  );
}

type OneDayProps = Readonly<{
  day: PlannedDay;
  days: Days;
  ahead: readonly string[];
  onChange: (days: Days) => void;
  onMoved: (date: string) => void;
}>;

export type ChangeWeekProps = Readonly<{
  week: string;
  today: string;
  days: Days;
  trained: readonly string[];
  /** The server holds days for this week now: taking them all out takes the week back. */
  hasKept: boolean;
  saving: boolean;
  onChange: (days: Days) => void;
  onSave: () => void;
  onCancel: () => void;
}>;

export function ChangeWeek(props: ChangeWeekProps) {
  const { spacing } = useTokens();
  const { week, today, days, trained, onChange } = props;
  const [picked, setPicked] = useState<string | null>(null);
  const day = picked === null ? null : dayOn(days, picked);
  const press = (date: string) => {
    onChange(withNewDay(days, date));
    setPicked(date);
  };
  const none = days.length === 0;
  return (
    <View style={{ gap: spacing.space4 }}>
      <Text level={4} tone="muted">
        {WEEK_PLAN_COPY.changeLead}
      </Text>
      <DayStrip
        days={stripDays({ week, today, days, trained, selected: picked, onPress: press })}
        accessibilityLabel={WEEK_PLAN_COPY.strip}
      />
      {day === null ? null : (
        <OneDay
          day={day}
          days={days}
          ahead={daysAhead(week, today)}
          onChange={onChange}
          onMoved={setPicked}
        />
      )}
      <View style={{ gap: spacing.space2 }}>
        <Button
          label={none && props.hasKept ? WEEK_PLAN_COPY.takeBack : WEEK_PLAN_COPY.save}
          onPress={props.onSave}
          busy={props.saving}
          disabled={none && !props.hasKept}
          fullWidth
        />
        <Button
          label={WEEK_PLAN_COPY.cancel}
          variant="ghost"
          onPress={props.onCancel}
          disabled={props.saving}
          fullWidth
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
});
