// The card on a finished workout done in a room, and on a room that is over: who did it, each with
// their minutes. Each person's check-in is their own, offered below as after any workout.

import { StyleSheet, View } from 'react-native';

import { useTokens } from '../styles/theme';
import { Card, Text } from '../ui';
import { finishersOf, stillGoing } from './finishers';
import type { Room } from './schemas';
import { FINISHED_COPY, ROOM_COPY } from './strings';

const LINE_LEVEL = 3;
const NOTE_LEVEL = 5;

export function RoomFinish({ room, stale }: Readonly<{ room: Room; stale: boolean }>) {
  const { spacing } = useTokens();
  const finishers = finishersOf(room);
  const going = stillGoing(room);
  return (
    <Card header={{ label: FINISHED_COPY.title }}>
      <View style={{ gap: spacing.space2 }}>
        {finishers.length === 0 ? (
          <Text level={LINE_LEVEL} tone="muted">
            {FINISHED_COPY.nobody}
          </Text>
        ) : null}
        {finishers.map((each) => (
          <View
            key={each.key}
            accessible
            accessibilityLabel={each.said}
            style={[styles.row, { gap: spacing.space3 }]}
          >
            <Text level={LINE_LEVEL} weight={600} style={styles.name}>
              {each.name}
            </Text>
            <Text level={LINE_LEVEL}>{each.minutes}</Text>
          </View>
        ))}
        {going === null ? null : (
          <Text level={NOTE_LEVEL} tone="muted">
            {`${FINISHED_COPY.stillGoing}: ${going}`}
          </Text>
        )}
        {stale ? (
          <Text level={NOTE_LEVEL} tone="muted">
            {ROOM_COPY.noSignal}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap' },
  name: { flexShrink: 1 },
});
