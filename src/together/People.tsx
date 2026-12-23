// Who is in the room, one row each: the circle, the name and how far they are. Each row is one thing
// to VoiceOver.

import { StyleSheet, View } from 'react-native';

import { useTokens } from '../styles/theme';
import { Card, Text } from '../ui';
import { MarkDisc } from './MarkDisc';
import type { Mark } from './room-view';
import { ROOM_COPY } from './strings';

const NAME_LEVEL = 3;
const WORDS_LEVEL = 4;

export function People({ marks, stale }: Readonly<{ marks: readonly Mark[]; stale: boolean }>) {
  const { spacing } = useTokens();
  return (
    <Card header={{ label: ROOM_COPY.whoIsIn, value: String(marks.length) }}>
      <View style={{ gap: spacing.space3 }}>
        {marks.map((mark) => (
          <View
            key={mark.key}
            accessible
            accessibilityLabel={mark.said}
            style={[styles.row, { gap: spacing.space3 }]}
          >
            <MarkDisc mark={mark} grey={stale && !mark.you} />
            <Text level={NAME_LEVEL} weight={600} style={styles.name}>
              {mark.name}
            </Text>
            <Text level={WORDS_LEVEL} tone="muted">
              {mark.words}
            </Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  name: { flexGrow: 1, flexShrink: 1 },
});
