// Today's card for the week ahead (PRD-004 US-401): next week's from Sunday at 08:00, the rest of
// this one's on any other day (week.ts). With a week planned, its strip and its days; with none, the
// way to plan it. It opens the week screen on that week. Nothing while Today's read is from an
// earlier day, and nothing against a server without the week ahead.

import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { DayStrip } from '../charts/DayStrip';
import { mondayOf } from '../lib/calendar';
import { useTokens } from '../styles/theme';
import { readOnSameDay } from '../today/dry-card';
import type { Today } from '../today/schemas';
import { Button, Card, Text } from '../ui';
import { weekPath } from './paths';
import { WEEK_PLAN_COPY } from './strings';
import { useWeekOffered, useWeekPlan } from './use-week-plan';
import { offeredWeek, trainedDates } from './week';
import { cardLine, stripDays } from './words';

type AheadProps = Readonly<{ today: Today; week: string }>;

function Ahead({ today, week }: AheadProps) {
  const { spacing } = useTokens();
  const router = useRouter();
  const days = useWeekPlan(week).data?.days ?? [];
  const which = week === mondayOf(today.date) ? 'this' : 'next';
  const planned = days.length > 0;
  return (
    <Card>
      <View style={{ gap: spacing.space3 }}>
        <Text variant="title" level={4} accessibilityRole="header">
          {WEEK_PLAN_COPY.title}
        </Text>
        {planned ? (
          <DayStrip
            days={stripDays({ week, today: today.date, days, trained: trainedDates(today) })}
            accessibilityLabel={WEEK_PLAN_COPY.strip}
          />
        ) : null}
        <Text level={4} tone={planned ? 'default' : 'muted'}>
          {cardLine(days, which)}
        </Text>
        <Button
          label={planned ? WEEK_PLAN_COPY.open : WEEK_PLAN_COPY.plan}
          variant={planned ? 'outline' : 'primary'}
          onPress={() => router.push(weekPath(week))}
          fullWidth
        />
      </View>
    </Card>
  );
}

export type WeekAheadCardProps = Readonly<{
  today: Today;
  now: number;
  /** When the phone read this Today from the server. */
  readAt: number;
}>;

export function WeekAheadCard({ today, now, readAt }: WeekAheadCardProps) {
  const offered = useWeekOffered();
  if (!offered || !readOnSameDay(now, readAt)) return null;
  return <Ahead today={today} week={offeredWeek(today.date, now)} />;
}
