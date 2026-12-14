// Check-in found (C-13): a workout read from Health and counted. "Done" puts it away; "That wasn't
// a workout" takes the check-in back (DELETE /v1/check-ins/{date}) while its day is open, and the
// phone never sends that workout again (it stays remembered as sent, sync.ts). The frame's "Tell
// the group when I check in" belongs to the group chat, a later slice: not drawn.

import { View } from 'react-native';

import { useTokens } from '../styles/theme';
import type { Today } from '../today/schemas';
import { WEEK_COPY } from '../today/strings';
import { useTakeBack } from '../today/use-today';
import { Button, Sheet, Text, useToast } from '../ui';
import { FOUND_COPY, STORE_NAME } from './strings';
import type { Counted } from './sync';
import type { HealthSource } from './types';
import { foundWords } from './words';

export type FoundSheetProps = {
  readonly counted: Counted | null;
  readonly source: HealthSource;
  readonly today: Today;
  readonly onClose: () => void;
};

function Body({
  counted,
  source,
  today,
  onClose,
}: FoundSheetProps & { readonly counted: Counted }) {
  const { spacing } = useTokens();
  const toast = useToast();
  const takeBack = useTakeBack();
  const words = foundWords(counted.checkIn, STORE_NAME[source]);
  const sessions = today.week?.sessions;
  const notAWorkout = () =>
    takeBack.mutate(counted.checkIn.date, {
      onSuccess: () => {
        toast.show(FOUND_COPY.takenBack);
        onClose();
      },
      onError: () => toast.show(WEEK_COPY.takeBackFailed),
    });
  return (
    <View style={{ gap: spacing.space3, padding: spacing.space4 }}>
      <Text variant="title" level={3} accessibilityRole="header">
        {FOUND_COPY.title}
      </Text>
      <Text level={4} tone="muted">
        {words.from}
      </Text>
      <Text level={3}>{words.line}</Text>
      <Text level={3} weight={600}>
        {FOUND_COPY.counted}
      </Text>
      {sessions === undefined ? null : (
        <Text level={4} tone="muted">
          {FOUND_COPY.ofWeek(sessions.done, sessions.target)}
        </Text>
      )}
      <Button label={FOUND_COPY.done} onPress={onClose} fullWidth />
      {today.checkInDays.includes(counted.checkIn.date) ? (
        <Button
          label={FOUND_COPY.notAWorkout}
          onPress={notAWorkout}
          busy={takeBack.isPending}
          variant="ghost"
          fullWidth
        />
      ) : null}
    </View>
  );
}

export function FoundSheet(props: FoundSheetProps) {
  const { counted } = props;
  return (
    <Sheet visible={counted !== null} onClose={props.onClose}>
      {counted === null ? null : <Body {...props} counted={counted} />}
    </Sheet>
  );
}
