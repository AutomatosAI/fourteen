// The workout's finish (PRD-002 US-204): how long it really took, then the check-in when it can
// count (finish.ts): the type, picked from Today's types, and one button. Under 20 minutes, a day
// that takes no check-in, or one already checked in, it says so and offers only Close. A refusal
// says why (src/today/refusals.ts) and keeps the finish to try again. Closing, or a check-in kept,
// puts the workout away: the phone keeps it no longer.

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useOneAtATime } from '../lib/one-at-a-time';
import { useTokens } from '../styles/theme';
import { checkInRefusalWords } from '../today/refusals';
import { CHECK_IN_TYPES, type CheckInType } from '../today/schemas';
import { CHECK_IN_COPY } from '../today/strings';
import { useCheckIn, useToday } from '../today/use-today';
import { wasAdded } from '../today/check-in';
import { Button, Pill, Text, useAnnounce, useToast } from '../ui';
import { BIG_BUTTON } from './layout';
import { finishOffer, finishSession, type FinishOffer } from './finish';
import type { Player } from './player';
import { FINISH_COPY, PLAYER_COPY } from './strings';

const LINE_LEVEL = 4;

function notOfferedWords(offer: FinishOffer): string | null {
  if (offer.kind === 'short') return FINISH_COPY.short;
  if (offer.kind === 'notADay') return FINISH_COPY.notADay;
  if (offer.kind === 'already') return FINISH_COPY.already;
  return null;
}

function CheckInOffer({ offer, player, onDone }: OfferProps) {
  const { spacing } = useTokens();
  const toast = useToast();
  const once = useOneAtATime();
  const checkIn = useCheckIn();
  const [type, setType] = useState<CheckInType>(player.type);
  const [problem, setProblem] = useState<string | null>(null);
  useAnnounce(problem, problem !== null);
  const send = () =>
    once((settled) => {
      setProblem(null);
      const session = finishSession(offer, type);
      checkIn.mutate(session, {
        onSuccess: (kept) => {
          toast.show(wasAdded(session, kept) ? FINISH_COPY.checkedIn : CHECK_IN_COPY.already);
          onDone();
        },
        onError: (error) => setProblem(checkInRefusalWords(error)),
        onSettled: settled,
      });
    });
  return (
    <View style={{ gap: spacing.space3 }}>
      <Text variant="title" level={4} accessibilityRole="header">
        {FINISH_COPY.checkInTitle}
      </Text>
      <Text variant="eyebrow" tone="muted">
        {FINISH_COPY.type}
      </Text>
      <View style={[styles.wrap, { gap: spacing.space2 }]}>
        {CHECK_IN_TYPES.map((each) => (
          <Pill
            key={each}
            label={CHECK_IN_COPY.types[each]}
            selected={each === type}
            onPress={() => setType(each)}
          />
        ))}
      </View>
      <Text level={5} tone="muted">
        {FINISH_COPY.healthNote}
      </Text>
      {problem === null ? null : (
        <Text level={LINE_LEVEL} tone="danger" accessibilityLiveRegion="polite">
          {problem}
        </Text>
      )}
      <Button
        label={FINISH_COPY.submit(offer.minutes)}
        onPress={send}
        busy={checkIn.isPending}
        fullWidth
        minHeight={BIG_BUTTON}
      />
      <Button label={FINISH_COPY.notNow} variant="ghost" onPress={onDone} fullWidth />
    </View>
  );
}

type OfferProps = {
  readonly offer: Extract<FinishOffer, { kind: 'offer' }>;
  readonly player: Player;
  readonly onDone: () => void;
};

export function FinishView({
  player,
  onDone,
}: {
  readonly player: Player;
  readonly onDone: () => void;
}) {
  const { spacing } = useTokens();
  const today = useToday().data;
  const offer = finishOffer(player, today);
  const words = notOfferedWords(offer);
  return (
    <View style={{ gap: spacing.space5 }}>
      <View style={{ gap: spacing.space2 }}>
        <Text variant="title" level={1} accessibilityRole="header">
          {FINISH_COPY.title}
        </Text>
        <Text level={2}>{player.workout.title}</Text>
        <Text level={3} weight={600}>
          {FINISH_COPY.took(offer.minutes)}
        </Text>
      </View>
      {offer.kind === 'offer' ? (
        <CheckInOffer offer={offer} player={player} onDone={onDone} />
      ) : (
        <View style={{ gap: spacing.space4 }}>
          <Text level={LINE_LEVEL}>{words}</Text>
          <Button label={PLAYER_COPY.close} onPress={onDone} fullWidth minHeight={BIG_BUTTON} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
});
