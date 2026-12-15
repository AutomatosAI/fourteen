// Coaches (C-14; US-113): the line, a row for each coach with its AI chip and its one line, opening
// the private thread, and "What Auto knows about me" with its count, read from the same answer the
// memories screen shows (use-memories.ts). A count not yet read, or that did not load, is not drawn.

import ChevronRight from 'lucide-react-native/icons/chevron-right';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useMemories } from '../memories/use-memories';
import { routes } from '../navigation/routes';
import { PLACE_COPY } from '../places/strings';
import { TAB_SCREEN_EDGES } from '../shell/tabs';
import { useTokens } from '../styles/theme';
import { Card, Chip, Header, ListRow, Screen, Text } from '../ui';
import { COACH_INK } from './Bubbles';
import { COACHES, threadPath, type Coach } from './coaches';
import { COACH_LINE, COACH_NAME, COACHES_COPY } from './strings';

const CHEVRON_SIZE = 18;

function CoachRow({ coach }: { readonly coach: Coach }) {
  const router = useRouter();
  const { colours, spacing } = useTokens();
  const name = COACH_NAME[coach];
  return (
    <Card onPress={() => router.push(threadPath(coach))} accessibilityLabel={name}>
      <View style={[styles.row, { gap: spacing.space3 }]}>
        <View style={[styles.grow, { gap: spacing.space1 }]}>
          <View style={[styles.row, { gap: spacing.space2 }]}>
            <Text variant="title" level={4} ink={COACH_INK[coach]}>
              {name}
            </Text>
            <Chip label={COACHES_COPY.ai} tone="accent" />
          </View>
          <Text level={4} tone="muted">
            {COACH_LINE[coach]}
          </Text>
        </View>
        <ChevronRight size={CHEVRON_SIZE} color={colours.mutedForeground} strokeWidth={2} />
      </View>
    </Card>
  );
}

export function CoachesScreen() {
  const router = useRouter();
  const { spacing } = useTokens();
  const memories = useMemories();
  const count = memories.data?.length;
  return (
    <Screen edges={TAB_SCREEN_EDGES} scroll>
      <Header title={PLACE_COPY.coaches.label} root />
      <View style={{ gap: spacing.space3, paddingHorizontal: spacing.space4 }}>
        <Text level={4} tone="muted">
          {COACHES_COPY.lead}
        </Text>
        {COACHES.map((coach) => (
          <CoachRow key={coach} coach={coach} />
        ))}
        <ListRow
          title={COACHES_COPY.knows}
          summary={count === undefined ? undefined : COACHES_COPY.things(count)}
          onPress={() => router.push(routes.memories)}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  grow: { flex: 1 },
});
