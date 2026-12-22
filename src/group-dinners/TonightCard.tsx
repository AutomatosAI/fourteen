// Today's card of the group's dinner tonight (PRD-009 US-904), from `dinnerTonight` alone; it opens
// the group's week. Drawn for the day Today was read on, never yesterday's as tonight's. While it is
// on Today, ticks waiting on the phone are sent when Today next hears from the server.

import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { mondayOf } from '../lib/calendar';
import { useTokens } from '../styles/theme';
import { readOnSameDay } from '../today/dry-card';
import type { Today } from '../today/schemas';
import { Card, Text } from '../ui';
import { groupDinnersPath } from './paths';
import { TONIGHT_COPY } from './strings';
import { useGroupDinnersOffered } from './use-group-dinners';
import { useSendTicks } from './use-ticks';

export type TonightCardProps = Readonly<{
  today: Today;
  now: number;
  /** When the phone read this Today from the server. */
  readAt: number;
}>;

export function TonightCard({ today, now, readAt }: TonightCardProps) {
  const router = useRouter();
  const { spacing } = useTokens();
  const offered = useGroupDinnersOffered();
  useSendTicks(readAt);
  const dinner = today.dinnerTonight;
  if (!offered || dinner === null || !readOnSameDay(now, readAt)) return null;
  const line = TONIGHT_COPY.line(dinner.title);
  const by = dinner.by.you ? TONIGHT_COPY.byYou : TONIGHT_COPY.by(dinner.by.displayName);
  return (
    <Card
      onPress={() => router.push(groupDinnersPath(mondayOf(today.date)))}
      accessibilityLabel={`${line}. ${by}`}
    >
      <View style={{ gap: spacing.space1 }}>
        <Text variant="title" level={5}>
          {line}
        </Text>
        <Text level={5} tone="muted">
          {by}
        </Text>
      </View>
    </Card>
  );
}
