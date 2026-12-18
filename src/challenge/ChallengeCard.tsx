// Today's challenge card (PRD-002 US-206): this week's challenge, what it takes, the person's own
// progress (or the group's for "Everyone trains") with who sees it, and who has done it. The owner
// may swap it while nobody has done it (`canSwap`, the server's). Nothing is drawn without one:
// before 08:00 on a week's first day, or once the season has ended.

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { View } from 'react-native';

import { queryKeys } from '../api/query-keys';
import { isApiError, userMessage } from '../api/errors';
import { useGroupClient } from '../group/use-on-screen';
import { longDate } from '../lib/calendar';
import { useOneAtATime } from '../lib/one-at-a-time';
import { liveNow } from '../session/generation';
import { useWhoSees } from '../sharing/use-who-sees';
import { useTokens } from '../styles/theme';
import type { Challenge, Today } from '../today/schemas';
import { WhoSees } from '../today/WhoSees';
import { Button, Card, Text, useToast } from '../ui';
import { swapChallenge } from './api';
import { CHALLENGE_COPY, CHALLENGE_HOW, CHALLENGE_NAME } from './strings';
import { doneByWords, progressWords } from './words';

function refusalWords(error: unknown): string {
  if (isApiError(error) && error.code === 'challenge_settled') return CHALLENGE_COPY.settled;
  if (isApiError(error) && error.code === 'owner_only') return CHALLENGE_COPY.ownerOnly;
  return userMessage(error);
}

function useSwap() {
  const { client, groupId } = useGroupClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => swapChallenge(client),
    onMutate: liveNow,
    // an answer that comes after the person left writes nothing, nor makes a Today that is not held
    onSuccess: (today, _asked, live) => {
      if (!live()) return;
      queryClient.setQueryData<Today>(queryKeys.today(groupId), (was) =>
        was === undefined ? was : today,
      );
    },
  });
}

export function ChallengeCard({ challenge }: { readonly challenge: Challenge }) {
  const { spacing } = useTokens();
  const toast = useToast();
  const once = useOneAtATime();
  const swap = useSwap();
  const seen = useWhoSees();
  const progress = progressWords(challenge);
  const doneBy = doneByWords(challenge);
  const onSwap = () =>
    once((settled) =>
      swap.mutate(undefined, {
        onSuccess: () => toast.show(CHALLENGE_COPY.swapped),
        onError: (error) => toast.show(refusalWords(error)),
        onSettled: settled,
      }),
    );
  return (
    <Card
      header={{
        label: CHALLENGE_COPY.eyebrow,
        value: CHALLENGE_COPY.until(longDate(challenge.endsOn)),
      }}
    >
      <View style={{ gap: spacing.space2 }}>
        <Text variant="title" level={3}>
          {CHALLENGE_NAME[challenge.kind]}
        </Text>
        <Text level={4}>{CHALLENGE_HOW[challenge.kind]}</Text>
        {progress === null ? null : (
          <Text level={4} weight={600}>
            {progress}
          </Text>
        )}
        {challenge.you === null ? null : <WhoSees seen={seen('today.challenge.you')} />}
        {doneBy === null ? null : (
          <Text level={5} tone="muted">
            {doneBy}
          </Text>
        )}
        <Text level={5} tone="subtle">
          {CHALLENGE_COPY.bragging}
        </Text>
        {challenge.canSwap ? (
          <Button
            label={CHALLENGE_COPY.swap}
            variant="outline"
            size="sm"
            onPress={onSwap}
            busy={swap.isPending}
          />
        ) : null}
      </View>
    </Card>
  );
}
