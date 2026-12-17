// Settings' Notifications (C-18): "Dry today? question · 21:30", which opens a sheet to switch it
// off or on and move its time in quarter hours (only for a person doing the dry days), then
// "Remind me on the day" (PRD-004 US-405, training-days.ts; not against a server without it), then the
// group's pushes: "Friends' check-ins" and "Quiet hours" (src/push/NotificationRows.tsx). A phone
// whose settings refuse Fourteen's notifications is told so, with the way to the phone's settings;
// one never asked is asked here, the app's one ask for the reminder and the pushes alike (this
// place stays open whatever the ask policy says).

import Bell from 'lucide-react-native/icons/bell';
import Minus from 'lucide-react-native/icons/minus';
import Plus from 'lucide-react-native/icons/plus';
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { useMe } from '../onboarding/use-me';
import { NotificationRows } from '../push/NotificationRows';
import { useTokens } from '../styles/theme';
import { Button, IconButton, ListRow, Section, Sheet, SwitchRow, Text } from '../ui';
import { useWeekOffered } from '../week-plan/use-week-plan';
import * as schedule from './schedule';
import { REMINDER_COPY, TRAINING_REMINDER_COPY } from './strings';
import { setReminder, usePermission, useReminderSettings } from './use-reminder';
import { setTrainingReminder, useTrainingReminder } from './use-training-reminders';

const LINE_LEVEL = 4;

function TimeRow({ settings }: { readonly settings: schedule.ReminderSettings }) {
  const { spacing } = useTokens();
  const time = schedule.timeWords(settings.minute);
  return (
    <View style={[styles.row, { gap: spacing.space3 }]}>
      <IconButton
        icon={Minus}
        accessibilityLabel={REMINDER_COPY.earlier}
        onPress={() => setReminder(schedule.earlier(settings))}
        disabled={!schedule.canEarlier(settings)}
        variant="outline"
      />
      <Text
        level={3}
        weight={600}
        style={styles.grow}
        accessibilityLabel={REMINDER_COPY.timeLabel(time)}
      >
        {REMINDER_COPY.at(time)}
      </Text>
      <IconButton
        icon={Plus}
        accessibilityLabel={REMINDER_COPY.later}
        onPress={() => setReminder(schedule.later(settings))}
        disabled={!schedule.canLater(settings)}
        variant="outline"
      />
    </View>
  );
}

function SheetBody({ onClose }: { readonly onClose: () => void }) {
  const { spacing } = useTokens();
  const settings = useReminderSettings();
  const { permission, ask } = usePermission();
  return (
    <View style={{ gap: spacing.space4, padding: spacing.space4 }}>
      <Text variant="title" level={3} accessibilityRole="header">
        {REMINDER_COPY.sheetTitle}
      </Text>
      <SwitchRow
        title={REMINDER_COPY.switchTitle}
        detail={REMINDER_COPY.switchDetail}
        value={settings.on}
        onChange={(on) => setReminder({ ...settings, on })}
      />
      {settings.on ? <TimeRow settings={settings} /> : null}
      {settings.on && permission === 'denied' ? (
        <>
          <Text level={LINE_LEVEL} tone="muted">
            {REMINDER_COPY.blocked}
          </Text>
          <Button
            label={REMINDER_COPY.openSettings}
            variant="outline"
            onPress={() => void Linking.openSettings()}
          />
        </>
      ) : null}
      {settings.on && permission === 'undetermined' ? (
        <Button label={REMINDER_COPY.allow} variant="outline" onPress={() => void ask()} />
      ) : null}
      <Button label={REMINDER_COPY.done} onPress={onClose} fullWidth />
    </View>
  );
}

/** The app's one ask, for a phone never asked; the way to the phone's settings for one refused. */
function PermissionRow() {
  const { permission, ask } = usePermission();
  if (permission === 'undetermined') {
    return (
      <>
        <Text level={LINE_LEVEL} tone="muted">
          {REMINDER_COPY.allowAllDetail}
        </Text>
        <Button label={REMINDER_COPY.allowAll} variant="outline" onPress={() => void ask()} />
      </>
    );
  }
  if (permission !== 'denied') return null;
  return (
    <>
      <Text level={LINE_LEVEL} tone="muted">
        {REMINDER_COPY.blocked}
      </Text>
      <Button
        label={REMINDER_COPY.openSettings}
        variant="outline"
        onPress={() => void Linking.openSettings()}
      />
    </>
  );
}

export function ReminderSection() {
  const settings = useReminderSettings();
  const doingDry = useMe().data?.targets?.dry ?? false;
  const weekOffered = useWeekOffered();
  const trainingReminder = useTrainingReminder();
  const [open, setOpen] = useState(false);
  const time = schedule.timeWords(settings.minute);
  return (
    <Section title={REMINDER_COPY.section}>
      {doingDry ? (
        <ListRow
          title={REMINDER_COPY.row}
          icon={Bell}
          trailing={<Text level={3}>{settings.on ? time : REMINDER_COPY.off}</Text>}
          accessibilityLabel={
            settings.on ? REMINDER_COPY.rowLabel(time) : REMINDER_COPY.rowOffLabel
          }
          onPress={() => setOpen(true)}
        />
      ) : (
        <Text level={LINE_LEVEL} tone="muted">
          {REMINDER_COPY.notDoingDry}
        </Text>
      )}
      {weekOffered ? (
        <SwitchRow
          title={TRAINING_REMINDER_COPY.switchTitle}
          detail={TRAINING_REMINDER_COPY.switchDetail}
          value={trainingReminder.on}
          onChange={setTrainingReminder}
        />
      ) : null}
      <NotificationRows />
      <PermissionRow />
      <Sheet visible={open} onClose={() => setOpen(false)}>
        {open ? <SheetBody onClose={() => setOpen(false)} /> : null}
      </Sheet>
    </Section>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  grow: { flex: 1, textAlign: 'center' },
});
