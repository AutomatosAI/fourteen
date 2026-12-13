// Today's ask for the daily dry question (US-108; app standard 7.3 and 7.4): in the app's own
// words, once a dry answer has been given (the moment a reminder is first useful), and only as the
// ask policy allows. "Turn on" shows the system's prompt; "Not now" holds the ask back a week, and
// after a second one only Settings offers it.

import { View } from 'react-native';

import { useTokens } from '../styles/theme';
import { Button, Card, Text } from '../ui';
import { timeWords } from './schedule';
import { REMINDER_COPY } from './strings';
import { declineReminder, useReminderSettings } from './use-reminder';

export type ReminderAskCardProps = {
  readonly onTurnOn: () => void;
};

export function ReminderAskCard({ onTurnOn }: ReminderAskCardProps) {
  const { spacing } = useTokens();
  const settings = useReminderSettings();
  return (
    <Card>
      <View style={{ gap: spacing.space2 }}>
        <Text variant="title" level={4} accessibilityRole="header">
          {REMINDER_COPY.askTitle}
        </Text>
        <Text level={4} tone="muted">
          {REMINDER_COPY.askBody(timeWords(settings.minute))}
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
