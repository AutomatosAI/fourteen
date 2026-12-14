// Today's ask for notifications (US-108, US-116; app standard 7.3 and 7.4), the app's one: in its
// own words, once a dry answer has been given (the moment a reminder is first useful) or, for a
// person not doing the dry days, once they have checked in (schedule.ts offerNotificationAsk), and
// only as the ask policy allows. "Turn on" shows the system's prompt, which covers the reminder and
// the group's pushes together; "Not now" holds the ask back a week, and after a second one only
// Settings offers it.

import { View } from 'react-native';

import { useTokens } from '../styles/theme';
import { Button, Card, Text } from '../ui';
import { timeWords } from './schedule';
import { REMINDER_COPY } from './strings';
import { declineReminder, useReminderSettings } from './use-reminder';

export type ReminderAskCardProps = {
  readonly onTurnOn: () => void;
  /** false: a person not doing the dry days, asked for the group's pushes alone. */
  readonly doingDry?: boolean;
};

export function ReminderAskCard({ onTurnOn, doingDry = true }: ReminderAskCardProps) {
  const { spacing } = useTokens();
  const settings = useReminderSettings();
  return (
    <Card>
      <View style={{ gap: spacing.space2 }}>
        <Text variant="title" level={4} accessibilityRole="header">
          {doingDry ? REMINDER_COPY.askTitle : REMINDER_COPY.askGroupTitle}
        </Text>
        <Text level={4} tone="muted">
          {doingDry
            ? REMINDER_COPY.askBody(timeWords(settings.minute))
            : REMINDER_COPY.askGroupBody}
        </Text>
        <View style={{ gap: spacing.space2 }}>
          <Button label={REMINDER_COPY.turnOn} onPress={onTurnOn} fullWidth />
          <Button
            label={REMINDER_COPY.notNow}
            variant="ghost"
            onPress={() => declineReminder(Date.now())}
            fullWidth
          />
        </View>
      </View>
    </Card>
  );
}
