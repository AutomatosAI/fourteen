// The Group place's card of the group's dinners (PRD-009 US-904): a row for this week's and one for
// next week's when the group has them, each opening its week. Nothing with neither.

import { useFocusEffect, useRouter } from 'expo-router';
import CookingPot from 'lucide-react-native/icons/cooking-pot';
import { useCallback } from 'react';

import { useTokens } from '../styles/theme';
import { Card, ListRow } from '../ui';
import { groupDinnersPath } from './paths';
import { GROUP_DINNERS_CARD_COPY } from './strings';
import { useGroupDinners, useGroupDinnersOffered, useGroupWeeks } from './use-group-dinners';
import { useSendTicks } from './use-ticks';
import { cardOf } from './view';

function Rows() {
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
  const rows = [
    { week: current, title: GROUP_DINNERS_CARD_COPY.current, data: thisWeek.data },
    { week: next, title: GROUP_DINNERS_CARD_COPY.next, data: nextWeek.data },
  ].flatMap(({ week, title, data }) => {
    const summary = data === undefined ? null : cardOf(data);
    return summary === null ? [] : [{ week, title, summary }];
  });
  if (rows.length === 0) return null;
  return (
    <Card padding="space3" style={{ marginHorizontal: spacing.space4 }}>
      {rows.map(({ week, title, summary }) => (
        <ListRow
          key={week}
          title={title}
          summary={summary}
          icon={CookingPot}
          onPress={() => router.push(groupDinnersPath(week))}
        />
      ))}
    </Card>
  );
}

export function PlaceCard() {
  return useGroupDinnersOffered() ? <Rows /> : null;
}
