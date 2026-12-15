// The workout's finish (PRD-002 US-204): how long it really took, then the check-in when it can
// count (finish.ts): the type, picked from Today's types, and one button. Under 20 minutes it says
// so and offers only Close. The offer is read from the finished workout alone, so it does not
// change while it is sent or after; the server decides the day and says when it takes none. A
// refusal says why (src/today/refusals.ts) and keeps the finish to try again. A check-in kept is
// told and puts the workout away (sendFinish) even when this screen has gone; the screen then
// goes back only if it is still there. Closing puts the workout away too.

import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useOneAtATime } from '../lib/one-at-a-time';
import { liveNow } from '../session/generation';
import { useTokens } from '../styles/theme';
import { checkInRefusalWords } from '../today/refusals';
import { CHECK_IN_TYPES, type CheckInType } from '../today/schemas';
import { CHECK_IN_COPY } from '../today/strings';
import { useCheckIn } from '../today/use-today';
import { Button, Pill, Text, useAnnounce, useToast } from '../ui';
import { BIG_BUTTON } from './layout';
import { finishOffer, finishSession, sendFinish, type FinishOffer } from './finish';
import type { Player } from './player';
import { FINISH_COPY, PLAYER_COPY } from './strings';
import { putAwayWorkout } from './use-player';

const LINE_LEVEL = 4;

/** False once the component has gone. */
function useStillHere() {
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  return here;
}

function CheckInOffer({ offer, player, onDone }: OfferProps) {
  const { spacing } = useTokens();
  const toast = useToast();
  const once = useOneAtATime();
  const checkIn = useCheckIn();
  const [type, setType] = useState<CheckInType>(player.type);
  const [problem, setProblem] = useState<string | null>(null);
  const here = useStillHere();
  useAnnounce(problem, problem !== null);
  const send = () =>
    once(async (settled) => {
      setProblem(null);
      const sent = await sendFinish(finishSession(offer, type), {
        send: checkIn.mutateAsync,
        live: liveNow(),
        say: toast.show,
        leave: () => {
          if (here.current) onDone();
        },
        putAway: () => putAwayWorkout(player.startedAt),
      });
      settled();
      if (!sent.ok && here.current) setProblem(checkInRefusalWords(sent.error));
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
  const offer: FinishOffer = finishOffer(player);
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
          <Text level={LINE_LEVEL}>{FINISH_COPY.short}</Text>
          <Button label={PLAYER_COPY.close} onPress={onDone} fullWidth minHeight={BIG_BUTTON} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
});
