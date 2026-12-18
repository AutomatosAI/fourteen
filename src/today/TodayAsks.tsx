// What Today asks for and shows besides the day itself: the daily question and the
// training days' reminders kept scheduled (src/reminders), the app's one ask for notifications (offerNotificationAsk: for a person doing
// the dry days on a day with the question, once a dry answer is given; for anyone else, once they
// have checked in today; the same card either way, in the words for which it is), the ask for
// Health when the ask policy offers it again, and a workout found in Health and counted (C-13).
// One ask at a time: first, once, the lines the wording gained for the week ahead (PRD-004 section 9,
// src/consent/MoreLinesCard.tsx), then the reminder's, then Health's. Each ask is the app's own
// words before any system prompt (app standard 7.3).

import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { MoreLinesCard } from '../consent/MoreLinesCard';
import { useMoreLines } from '../consent/use-more-lines';
import { FoundSheet } from '../health/FoundSheet';
import { isReading, offerHealthAsk } from '../health/memory';
import { HEALTH_CARD_COPY, STORE_NAME } from '../health/strings';
import {
  declineHealth,
  useHealthAvailability,
  useHealthMemory,
  useHealthPort,
  useWorkoutSync,
} from '../health/use-health';
import { routes } from '../navigation/routes';
import { ReminderAskCard } from '../reminders/ReminderAskCard';
import { dryQuestionToday, offerNotificationAsk } from '../reminders/schedule';
import { usePermission, useReminderSchedule, useReminderSettings } from '../reminders/use-reminder';
import { useTrainingReminders } from '../reminders/use-training-reminders';
import { useTokens } from '../styles/theme';
import { Button, Card, Text } from '../ui';
import { checkInActions } from './check-in';
import type { Today } from './schemas';

function HealthCard({ store }: { readonly store: string }) {
  const router = useRouter();
  const { spacing } = useTokens();
  return (
    <Card>
      <View style={{ gap: spacing.space2 }}>
        <Text variant="title" level={4} accessibilityRole="header">
          {HEALTH_CARD_COPY.title}
        </Text>
        <Text level={4} tone="muted">
          {HEALTH_CARD_COPY.body(store)}
        </Text>
        <Button
          label={HEALTH_CARD_COPY.open}
          onPress={() => router.push(routes.healthAsk)}
          fullWidth
        />
        <Button
          label={HEALTH_CARD_COPY.notNow}
          variant="ghost"
          onPress={() => declineHealth(Date.now())}
          fullWidth
        />
      </View>
    </Card>
  );
}

type Ask = 'lines' | 'reminder' | 'health';

/** The one ask shown now: the first that is due, in this order; null with none. */
function firstAsk(due: Readonly<Record<Ask, boolean>>): Ask | null {
  return (['lines', 'reminder', 'health'] as const).find((ask) => due[ask]) ?? null;
}

export type TodayAsksProps = {
  readonly today: Today;
  readonly now: number;
  readonly fresh: Today | undefined;
  readonly freshAt: number;
};

export function TodayAsks({ today, now, fresh, freshAt }: TodayAsksProps) {
  const doingDry = today.dry.doing;
  const settings = useReminderSettings();
  const { permission, ask: askPermission } = usePermission();
  const port = useHealthPort();
  const memory = useHealthMemory();
  const found = useHealthAvailability();
  const sync = useWorkoutSync(fresh, freshAt);
  const lines = useMoreLines();
  const questionToday = dryQuestionToday(today);
  useReminderSchedule(doingDry, questionToday, permission);
  useTrainingReminders(today, permission);
  const answeredToday = today.dry.today?.answer != null;
  const checkedInToday =
    today.week !== null &&
    checkInActions(today.date, today.checkInDays, today.week.days).checkedInToday;
  const reminder =
    permission !== null &&
    offerNotificationAsk({
      settings,
      doingDry,
      dryQuestionToday: questionToday,
      permission,
      answeredToday,
      checkedInToday,
      now,
    });
  const health = found === 'available' && !isReading(memory) && offerHealthAsk(memory, now);
  const ask = firstAsk({ lines: lines.shown, reminder, health });
  return (
    <>
      {ask === 'lines' ? <MoreLinesCard agreed={lines.agreed} onNotNow={lines.decline} /> : null}
      {ask === 'reminder' ? (
        <ReminderAskCard
          onTurnOn={() => void askPermission()}
          doingDry={doingDry && questionToday}
        />
      ) : null}
      {ask === 'health' ? <HealthCard store={STORE_NAME[port.source]} /> : null}
      <FoundSheet
        counted={sync.counted}
        source={port.source}
        today={today}
        onClose={sync.dismiss}
      />
    </>
  );
}
