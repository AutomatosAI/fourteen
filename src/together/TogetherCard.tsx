// Today's card for the group's room (PRD-009 US-903): "Tom is about to start Full body 20. Join
// in?", and the way into it. Shown only from a fresh read of Today, as "training now" is: what the
// phone held from before says nothing of a room open now. Nothing while there is none, or the server
// has no training together. It also tells the room of a workout put away since.

import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { sharedOffered } from '../consent/health';
import { useMyGroups } from '../group/use-on-screen';
import { useMe } from '../onboarding/use-me';
import { useTokens } from '../styles/theme';
import { readOnSameDay } from '../today/dry-card';
import type { Today } from '../today/schemas';
import { READ_FRESH_MS } from '../training-now/now';
import { Button, Card, Text } from '../ui';
import { roomPath } from './path';
import { todayWords } from './room-view';
import { TODAY_ROOM_COPY } from './strings';
import { useRoomLink } from './use-link';
import { useRoomProgress } from './use-room-progress';

type TogetherCardProps = Readonly<{ today: Today; now: number; readAt: number }>;

export function TogetherCard({ today, now, readAt }: TogetherCardProps) {
  const router = useRouter();
  const { spacing } = useTokens();
  const consent = useMe().data?.consent;
  const groupId = useMyGroups().onScreen?.id;
  const link = useRoomLink();
  useRoomProgress();
  const room = today.together;
  const fresh = readOnSameDay(now, readAt) && now - readAt <= READ_FRESH_MS;
  if (room === null || !fresh || groupId === undefined) return null;
  if (consent === undefined || !sharedOffered(consent)) return null;
  return (
    <Card header={{ label: TODAY_ROOM_COPY.title }}>
      <View style={{ gap: spacing.space3 }}>
        <Text level={3} weight={600}>
          {todayWords(room, link?.roomId === room.id)}
        </Text>
        <Button
          label={TODAY_ROOM_COPY.open}
          onPress={() => router.push(roomPath(groupId, room.id))}
          fullWidth
        />
      </View>
    </Card>
  );
}
