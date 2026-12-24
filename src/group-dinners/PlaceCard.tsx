// The Group place's card of the group's dinners (PRD-009 US-904): one row, for this week's dinners
// or, when this week has none, next week's; it opens the group's week, where either can be picked.
// One row, over the chat; at a large text size the chat draws it at the top of what scrolls instead
// (`inChat`), so it never takes the messages' room. Its count is the list's, with the ticks that wait
// on this phone. Nothing with neither, and nothing on a wide window, where the week itself stands
// beside the chat (src/chat/GroupAside.tsx).

import { useFocusEffect, useRouter } from 'expo-router';
import CookingPot from 'lucide-react-native/icons/cooking-pot';
import { useCallback } from 'react';

import { useWidthClass } from '../layout/use-layout';
import { useTokens } from '../styles/theme';
import { Card, ListRow } from '../ui';
import { useGroupClient } from '../group/use-on-screen';
import { groupDinnersPath } from './paths';
import type { GroupDinners } from './schemas';
import { GROUP_DINNERS_CARD_COPY } from './strings';
import { useGroupDinners, useGroupDinnersOffered, useGroupWeeks } from './use-group-dinners';
import { useSendTicks, useWaitingTicks } from './use-ticks';
import { placeRowOf, withWaitingTicks } from './view';

function Row({ inChat }: PlaceCardProps) {
  const router = useRouter();
  const { spacing } = useTokens();
  const { current, next } = useGroupWeeks();
  const thisWeek = useGroupDinners(current);
  const nextWeek = useGroupDinners(next);
  const waiting = useWaitingTicks(useGroupClient().groupId);
  const drawn = (week: string, dinners: GroupDinners | undefined) =>
    withWaitingTicks(dinners, waiting(week));
  useSendTicks(Math.max(thisWeek.dataUpdatedAt, nextWeek.dataUpdatedAt));
  const { refetch: readThis } = thisWeek;
  const { refetch: readNext } = nextWeek;
  useFocusEffect(
    useCallback(() => {
      void readThis();
      void readNext();
    }, [readThis, readNext]),
  );
  const row = placeRowOf([
    {
      week: current,
      title: GROUP_DINNERS_CARD_COPY.current,
      dinners: drawn(current, thisWeek.data),
    },
    { week: next, title: GROUP_DINNERS_CARD_COPY.next, dinners: drawn(next, nextWeek.data) },
  ]);
  if (row === null) return null;
  const over = { marginHorizontal: spacing.space4, marginVertical: spacing.space2 };
  return (
    <Card padding="space3" style={inChat ? undefined : over}>
      <ListRow
        title={row.title}
        summary={row.summary}
        icon={CookingPot}
        onPress={() => router.push(groupDinnersPath(row.week))}
      />
    </Card>
  );
}

export type PlaceCardProps = Readonly<{
  /** Drawn in what the chat scrolls, which has its own margins. */
  inChat?: boolean;
}>;

export function PlaceCard({ inChat = false }: PlaceCardProps) {
  const beside = useWidthClass() === 'wide';
  return useGroupDinnersOffered() && !beside ? <Row inChat={inChat} /> : null;
}
