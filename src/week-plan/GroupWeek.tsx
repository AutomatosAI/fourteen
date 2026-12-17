// The group's week on the week screen (PRD-004 US-402): a strip that marks the days with two or
// more people in, and under it each day somebody is in, by the part of the day, with "Me too" for a
// day the person is not in. "Me too" keeps that day beside what the server holds (api.ts addDay), so
// it needs the wording first, as keeping a week does; the week screen's own step asks for it.

import { StyleSheet, View } from 'react-native';

import { sayDay } from '../charts/day-strip';
import { DayStrip } from '../charts/DayStrip';
import { isMoreRefusal, type MoreFirst } from '../consent/MoreFirst';
import { weekdayName } from '../lib/calendar';
import { useOneAtATime } from '../lib/one-at-a-time';
import { listInWords } from '../lib/words';
import { useTokens } from '../styles/theme';
import { Button, Card, Text, useToast } from '../ui';
import { DayRow } from './DayRow';
import { weekRefusalWords } from './refusals';
import type { PlannedDay, TogetherDay, WeekPlan } from './schemas';
import { TOGETHER_COPY } from './strings';
import { isTogether, meTooDay, offersMeToo, partsIn, togetherStrip, type PartIn } from './together';
import { useAddDay } from './use-week-plan';
import { sessionWords } from './words';

export type GroupWeekProps = Readonly<{
  week: string;
  today: string;
  plan: WeekPlan;
  more: MoreFirst;
  /** The answer was read since the screen opened: nothing is changed from an older one. */
  canChange: boolean;
}>;

function useMeToo(week: string, more: MoreFirst) {
  const toast = useToast();
  const once = useOneAtATime();
  const add = useAddDay(week);
  const run = (day: PlannedDay) =>
    once((settled) => {
      add
        .mutateAsync(day)
        .then(() => toast.show(TOGETHER_COPY.youreIn))
        .catch((error: unknown) => {
          if (isMoreRefusal(error)) more.ask(() => run(day));
          else toast.show(weekRefusalWords(error));
        })
        .finally(settled);
    });
  return { meToo: (day: PlannedDay) => more.first(() => run(day)), busy: add.isPending };
}

function Part({ date, beside, offered, disabled, onMeToo }: PartProps) {
  const { spacing } = useTokens();
  const names = listInWords(beside.names);
  return (
    <View style={[styles.row, { gap: spacing.space3 }]}>
      <View accessible style={styles.grow}>
        <Text level={3} weight={600}>
          {names}
        </Text>
        <Text level={4} tone="muted">
          {sessionWords(beside.part, beside.type)}
        </Text>
      </View>
      {offered ? (
        <Button
          label={TOGETHER_COPY.meToo}
          accessibilityLabel={TOGETHER_COPY.meTooLabel(names, weekdayName(date))}
          variant="outline"
          size="sm"
          onPress={() => onMeToo(meTooDay(date, beside))}
          disabled={disabled}
        />
      ) : null}
    </View>
  );
}

type PartProps = Readonly<{
  date: string;
  beside: PartIn;
  offered: boolean;
  disabled: boolean;
  onMeToo: (day: PlannedDay) => void;
}>;

function Day({ day, today, mine, disabled, onMeToo }: DayProps) {
  return (
    <DayRow date={day.date} says={sayDay(day.date, day.date === today, '')}>
      {isTogether(day) ? <Text variant="eyebrow">{TOGETHER_COPY.together}</Text> : null}
      {partsIn(day).map((beside) => (
        <Part
          key={beside.part}
          date={day.date}
          beside={beside}
          offered={offersMeToo(day, mine)}
          disabled={disabled}
          onMeToo={onMeToo}
        />
      ))}
    </DayRow>
  );
}

type DayProps = Readonly<{
  day: TogetherDay;
  today: string;
  mine: readonly PlannedDay[];
  disabled: boolean;
  onMeToo: (day: PlannedDay) => void;
}>;

export function GroupWeek({ week, today, plan, more, canChange }: GroupWeekProps) {
  const { spacing } = useTokens();
  const { meToo, busy } = useMeToo(week, more);
  const { together, days } = plan;
  return (
    <Card>
      <View style={{ gap: spacing.space4 }}>
        <Text variant="title" level={4} accessibilityRole="header">
          {TOGETHER_COPY.title}
        </Text>
        <DayStrip
          days={togetherStrip(week, today, together)}
          accessibilityLabel={TOGETHER_COPY.strip}
        />
        {together.length === 0 ? (
          <Text level={4} tone="muted">
            {TOGETHER_COPY.nobody}
          </Text>
        ) : (
          together.map((day) => (
            <Day
              key={day.date}
              day={day}
              today={today}
              mine={days}
              disabled={busy || !canChange}
              onMeToo={meToo}
            />
          ))
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  grow: { flexGrow: 1, flexShrink: 1 },
});
