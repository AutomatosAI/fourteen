// Settings' Notifications, the push rows (US-116, C-18), under the daily dry question (whose time
// stays the phone's own): "Friends' check-ins" and, from a server with it, "Friends training now"
// (PRD-004 US-413), each a switch, and "Quiet hours" (from, to, or off) with
// "On the group's clock" under it, because the server keeps them on the group's clock. Both on
// GET and PUT /v1/me/notifications (use-notifications.ts). The group's mute is Group settings'.

import Minus from 'lucide-react-native/icons/minus';
import Moon from 'lucide-react-native/icons/moon';
import Plus from 'lucide-react-native/icons/plus';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTokens } from '../styles/theme';
import { FRIENDS_TRAINING_COPY } from '../training-now/strings';
import { Button, IconButton, ListRow, Sheet, SwitchRow, Text } from '../ui';
import { moved, quietOn, type QuietEnd } from './quiet-hours';
import type { Notifications, QuietHours } from './schemas';
import { PUSH_COPY } from './strings';
import { useNotifications, useSaveNotifications } from './use-notifications';

const LINE_LEVEL = 4;
const END_WORDS: Readonly<Record<QuietEnd, string>> = Object.freeze({
  from: PUSH_COPY.from,
  to: PUSH_COPY.to,
});

type Change = (next: Notifications) => void;

function EndRow(props: {
  readonly hours: QuietHours;
  readonly end: QuietEnd;
  readonly onChange: (hours: QuietHours) => void;
}) {
  const { spacing } = useTokens();
  const { hours, end, onChange } = props;
  const words = END_WORDS[end];
  return (
    <View style={[styles.row, { gap: spacing.space3 }]}>
      <IconButton
        icon={Minus}
        accessibilityLabel={PUSH_COPY.earlier(words)}
        onPress={() => onChange(moved(hours, end, -1))}
        variant="outline"
      />
      <Text level={3} weight={600} style={styles.grow}>
        {PUSH_COPY.at(words, hours[end])}
      </Text>
      <IconButton
        icon={Plus}
        accessibilityLabel={PUSH_COPY.later(words)}
        onPress={() => onChange(moved(hours, end, 1))}
        variant="outline"
      />
    </View>
  );
}

function QuietSheetBody(props: {
  readonly settings: Notifications;
  readonly onChange: Change;
  readonly onClose: () => void;
}) {
  const { spacing } = useTokens();
  const { settings, onChange } = props;
  const hours = settings.quietHours;
  const setHours = (quietHours: QuietHours | null) => onChange({ ...settings, quietHours });
  return (
    <View style={{ gap: spacing.space4, padding: spacing.space4 }}>
      <Text variant="title" level={3} accessibilityRole="header">
        {PUSH_COPY.quietHours}
      </Text>
      <SwitchRow
        title={PUSH_COPY.quietSwitch}
        detail={PUSH_COPY.quietSwitchDetail}
        value={hours !== null}
        onChange={(on) => setHours(on ? quietOn() : null)}
      />
      {hours === null ? null : (
        <>
          <EndRow hours={hours} end="from" onChange={setHours} />
          <EndRow hours={hours} end="to" onChange={setHours} />
        </>
      )}
      <Text level={LINE_LEVEL} tone="muted">
        {PUSH_COPY.groupClock}
      </Text>
      <Button label={PUSH_COPY.done} onPress={props.onClose} fullWidth />
    </View>
  );
}

/** "Friends' check-ins" and "Quiet hours", once the server has answered; nothing before. */
export function NotificationRows() {
  const settings = useNotifications().data;
  const save = useSaveNotifications();
  const [open, setOpen] = useState(false);
  if (settings === undefined) return null;
  const window =
    settings.quietHours === null
      ? PUSH_COPY.quietOff
      : PUSH_COPY.quietWindow(settings.quietHours.from, settings.quietHours.to);
  return (
    <>
      <SwitchRow
        title={PUSH_COPY.friendsCheckIns}
        detail={PUSH_COPY.friendsCheckInsDetail}
        value={settings.friendsCheckIns}
        onChange={(friendsCheckIns) => save.mutate({ ...settings, friendsCheckIns })}
      />
      {settings.friendsTrainingNow === undefined ? null : (
        <SwitchRow
          title={FRIENDS_TRAINING_COPY.title}
          detail={FRIENDS_TRAINING_COPY.detail}
          value={settings.friendsTrainingNow}
          onChange={(friendsTrainingNow) => save.mutate({ ...settings, friendsTrainingNow })}
        />
      )}
      <ListRow
        title={PUSH_COPY.quietHours}
        summary={PUSH_COPY.groupClock}
        icon={Moon}
        trailing={<Text level={3}>{window}</Text>}
        accessibilityLabel={PUSH_COPY.quietRowLabel(window)}
        onPress={() => setOpen(true)}
      />
      <Sheet visible={open} onClose={() => setOpen(false)}>
        {open ? (
          <QuietSheetBody
            settings={settings}
            onChange={(next) => save.mutate(next)}
            onClose={() => setOpen(false)}
          />
        ) : null}
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  grow: { flex: 1, textAlign: 'center' },
});
