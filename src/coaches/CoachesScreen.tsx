// Coaches (C-14; US-113): the line, a row for each coach the server has (PRD-003 US-304: Physio
// and Sleep only once their agents are set) with its AI chip and its one line, opening the private
// thread, and "What Auto knows about me" with its count, read from the same answer the memories
// screen shows (use-memories.ts). A count not yet read, or that did not load, is not drawn.
// Under the coaches, Workouts and Recipes (PRD-002 US-204, US-205): the person's own, the group's
// and the library everyone has (PRD-007; src/book). On a wide window (the iPad standard, T4) the
// thread stands beside the coaches, Auto's until another is picked; narrower, a row opens the
// thread's own screen, which is this one with the coach the route names.

import ChevronRight from 'lucide-react-native/icons/chevron-right';
import CookingPot from 'lucide-react-native/icons/cooking-pot';
import Dumbbell from 'lucide-react-native/icons/dumbbell';
import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';

import { BOOK_COPY } from '../book/strings';
import { TwoColumns } from '../layout/TwoColumns';
import { useListDetail } from '../layout/use-list-detail';
import { useMemories } from '../memories/use-memories';
import { routes } from '../navigation/routes';
import { PLACE_COPY } from '../places/strings';
import { TAB_SCREEN_EDGES } from '../shell/tabs';
import { useTokens } from '../styles/theme';
import { Card, Chip, Header, ListRow, Text } from '../ui';
import { cardPaint } from '../ui/variants';
import { ChatFrame } from './ChatFrame';
import { threadPath, type Coach } from './coaches';
import { COACH_INK } from './inks';
import { COACH_LINE, COACH_NAME, COACHES_COPY } from './strings';
import { ThreadPane } from './ThreadScreen';
import { useCoachRoster } from './use-roster';

const CHEVRON_SIZE = 18;

type CoachRowProps = Readonly<{
  coach: Coach;
  /** Its thread is the one beside the list. */
  beside: boolean;
  onOpen: (coach: Coach) => void;
}>;

function CoachRow({ coach, beside, onOpen }: CoachRowProps) {
  const { colours, spacing } = useTokens();
  const name = COACH_NAME[coach];
  // this look draws a selected card as any other, so the one beside the list is lit here
  const lit = {
    backgroundColor: cardPaint(colours, true).backgroundColor,
    borderColor: colours.mutedForeground,
  };
  return (
    <Card
      onPress={() => onOpen(coach)}
      accessibilityLabel={name}
      selected={beside}
      style={beside ? lit : undefined}
    >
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

type CoachListProps = Readonly<{
  marked: Coach | null;
  onOpen: (coach: Coach) => void;
}>;

function CoachList({ marked, onOpen }: CoachListProps) {
  const router = useRouter();
  const { spacing } = useTokens();
  const memories = useMemories();
  const roster = useCoachRoster();
  const count = memories.data?.length;
  return (
    <ScrollView contentContainerStyle={styles.all} keyboardShouldPersistTaps="handled">
      <Header title={PLACE_COPY.coaches.label} root />
      <View style={{ gap: spacing.space3, paddingHorizontal: spacing.space4 }}>
        <Text level={4} tone="muted">
          {COACHES_COPY.lead(roster.length)}
        </Text>
        {roster.map((coach) => (
          <CoachRow key={coach} coach={coach} beside={marked === coach} onOpen={onOpen} />
        ))}
        <Card padding="space2">
          <ListRow
            title={BOOK_COPY.workouts}
            summary={BOOK_COPY.workoutsLine}
            icon={Dumbbell}
            onPress={() => router.push(routes.workouts)}
          />
          <ListRow
            title={BOOK_COPY.recipes}
            summary={BOOK_COPY.recipesLine}
            icon={CookingPot}
            onPress={() => router.push(routes.recipes)}
          />
        </Card>
        <ListRow
          title={COACHES_COPY.knows}
          summary={count === undefined ? undefined : COACHES_COPY.things(count)}
          onPress={() => router.push(routes.memories)}
        />
      </View>
    </ScrollView>
  );
}

/** The place, and each thread's own screen: `initial` is the coach a thread's route names. */
export function CoachesScreen({ initial = null }: { readonly initial?: Coach | null }) {
  const roster = useCoachRoster();
  const view = useListDetail<Coach>(initial, roster[0] ?? null, 'coach');
  const { shown } = view;
  return (
    <ChatFrame
      edges={initial === null ? TAB_SCREEN_EDGES : undefined}
      width={view.wide ? 'full' : 'reading'}
    >
      <TwoColumns
        narrow={view.narrow}
        onSecondTouch={view.hold}
        first={
          <CoachList marked={view.marked} onOpen={(coach) => view.open(coach, threadPath(coach))} />
        }
        second={
          shown === null ? null : (
            <ThreadPane key={shown} coach={shown} back={view.back} onPick={view.setPicked} />
          )
        }
      />
    </ChatFrame>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  grow: { flex: 1 },
  all: { flexGrow: 1 },
});
