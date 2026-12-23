// The player's one line (PRD-009 US-903): each person's initial and how far they are, in the order
// they joined, their circle filled once they finish. It scrolls sideways, so a big group or the
// largest text takes no more height, and its bar shows for a moment whenever there is more to see. A
// tap opens the room. Who finishes is told to VoiceOver.

import { useRouter } from 'expo-router';
import { useCallback, useRef } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { useTokens } from '../styles/theme';
import { KeyPress, Text, useAnnounce } from '../ui';
import { MIN_TOUCH } from '../ui/paint';
import { MarkDisc } from './MarkDisc';
import { roomPath } from './path';
import { finishedWords, type Mark } from './room-view';
import { MARK_COPY } from './strings';

const WORDS_LEVEL = 5;

type PersonProps = Readonly<{ mark: Mark; grey: boolean; onPress: () => void }>;

function Person({ mark, grey, onPress }: PersonProps) {
  const { spacing } = useTokens();
  return (
    <KeyPress
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={mark.said}
      accessibilityHint={MARK_COPY.lineHint}
      face={() => [styles.person, { gap: spacing.space2 }]}
    >
      {() => (
        <>
          <MarkDisc mark={mark} grey={grey} />
          <Text level={WORDS_LEVEL} weight={600} tone={grey ? 'muted' : undefined}>
            {mark.words}
          </Text>
        </>
      )}
    </KeyPress>
  );
}

type RoomLineProps = Readonly<{ marks: readonly Mark[]; stale: boolean; groupId: string }>;

export function RoomLine({ marks, stale, groupId }: RoomLineProps) {
  const { spacing } = useTokens();
  const router = useRouter();
  const finished = finishedWords(marks);
  const line = useRef<ScrollView>(null);
  // drawn again when who is in it changes the width; nothing shows when all of it fits
  const flash = useCallback(() => line.current?.flashScrollIndicators(), []);
  useAnnounce(finished, finished !== null, { changesOnly: true });
  return (
    <ScrollView
      ref={line}
      horizontal
      onContentSizeChange={flash}
      style={styles.line}
      contentContainerStyle={{ paddingHorizontal: spacing.space4, gap: spacing.space5 }}
    >
      {marks.map((mark) => (
        <Person
          key={mark.key}
          mark={mark}
          grey={stale && !mark.you}
          onPress={() => router.push(roomPath(groupId))}
        />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  line: { flexGrow: 0 },
  person: { flexDirection: 'row', alignItems: 'center', minHeight: MIN_TOUCH },
});
