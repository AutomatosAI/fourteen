// The Group place's card of the group's dinners (PRD-009 US-904): one row, for this week's dinners
// or, when this week has none, next week's; it opens the group's week, where either can be picked.
// One row, because it sits above the chat also at the largest text size. Nothing with neither.

import { useFocusEffect, useRouter } from 'expo-router';
import CookingPot from 'lucide-react-native/icons/cooking-pot';
import { useCallback } from 'react';

import { useTokens } from '../styles/theme';
import { Card, ListRow } from '../ui';
import { groupDinnersPath } from './paths';
import { GROUP_DINNERS_CARD_COPY } from './strings';
import { useGroupDinners, useGroupDinnersOffered, useGroupWeeks } from './use-group-dinners';
import { useSendTicks } from './use-ticks';
import { placeRowOf } from './view';

function Row() {
  const router = useRouter();
  const { spacing } = useTokens();
  const { current, next } = useGroupWeeks();
  const thisWeek = useGroupDinners(current);
  const nextWeek = useGroupDinners(next);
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
    { week: current, title: GROUP_DINNERS_CARD_COPY.current, dinners: thisWeek.data },
    { week: next, title: GROUP_DINNERS_CARD_COPY.next, dinners: nextWeek.data },
  ]);
  if (row === null) return null;
  return (
    <Card padding="space3" style={{ marginHorizontal: spacing.space4 }}>
      <ListRow
        title={row.title}
        summary={row.summary}
        icon={CookingPot}
        onPress={() => router.push(groupDinnersPath(row.week))}
      />
    </Card>
  );
}

export function PlaceCard() {
  return useGroupDinnersOffered() ? <Row /> : null;
}
