// The workout's finish (PRD-002 US-204): how long it really took, then the check-in when it can
// count (finish.ts): the type, picked from Today's types, and one button. Under 20 minutes it says
// so and offers only Close, and so does one the person's watch saved to Apple Health, which checks
// itself in (src/watch). The offer is read from the finished workout alone, so it does not
// change while it is sent or after; the server decides the day and says when it takes none. A
// refusal says why (src/today/refusals.ts) and keeps the finish to try again. A check-in kept is
// told and puts the workout away (sendFinish) even when this screen has gone; the screen then
// goes back only if it is still there. Closing puts the workout away too.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useOneAtATime } from '../lib/one-at-a-time';
import { liveNow } from '../session/generation';
import { PLAYER_TITLES } from '../styles/fourteen-type';
import { useTokens } from '../styles/theme';
import { RoomFinish } from '../together/RoomFinish';
import type { PlayerRoom } from '../together/use-player-room';
import { checkInRefusalWords } from '../today/refusals';
import { CHECK_IN_TYPES, type CheckInType } from '../today/schemas';
import { CHECK_IN_COPY } from '../today/strings';
import { useCheckIn } from '../today/use-today';
import { Button, Card, Pill, Text, useAnnounce, useToast } from '../ui';
import { WATCH_COPY } from '../watch/strings';
import { useSavedByWatch } from '../watch/use-watch-link';
import { CountFace } from './Dial';
import { FINISH_FACE } from './dial-model';
import { BIG_BUTTON } from './layout';
import { finishOffer, finishSession, sendFinish, type FinishOffer } from './finish';
import type { Player } from './player';
import { PlayerFoot } from './PlayerFoot';
import { FINISH_COPY, PLAYER_COPY } from './strings';
import { putAwayWorkout } from './use-player';

const PROBLEM_LEVEL = 3;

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

type FinishedProps = Readonly<{
  player: Player;
  minutes: number;
  /** What the card says, and the keys at the foot. */
  children: ReactNode;
  foot: ReactNode;
  /** The room it was done in; null for one done alone. */
  room: PlayerRoom | null;
}>;

/** Done, what was done, and the minutes on a raised face; then a card, and the keys at the foot. */
function Finished({ player, minutes, children, foot, room }: FinishedProps) {
  const { spacing } = useTokens();
  return (
    <View style={styles.grow}>
      <ScrollView
        style={styles.grow}
        contentContainerStyle={{ padding: spacing.space4, gap: spacing.space4 }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ gap: spacing.space1 }}>
          <Text
            variant="title"
            level={1}
            accessibilityRole="header"
            style={[PLAYER_TITLES.large, styles.centre]}
          >
            {FINISH_COPY.title}
          </Text>
          <Text level={1} weight={500} style={styles.centre}>
            {player.workout.title}
          </Text>
        </View>
        <CountFace
          size={FINISH_FACE}
          value={minutes}
          label={FINISH_COPY.took(minutes)}
          unit={FINISH_COPY.minutesWord(minutes)}
        />
        {room === null ? null : <RoomFinish room={room.room} stale={room.stale} />}
        <Card>{children}</Card>
      </ScrollView>
      <PlayerFoot>{foot}</PlayerFoot>
    </View>
  );
}

type TypePickerProps = Readonly<{ type: CheckInType; onPick: (type: CheckInType) => void }>;

function TypePicker({ type, onPick }: TypePickerProps) {
  const { spacing } = useTokens();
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
            onPress={() => onPick(each)}
          />
        ))}
      </View>
      <Text level={5} tone="muted">
        {FINISH_COPY.healthNote}
      </Text>
    </View>
  );
}

function CheckInOffer({ offer, player, onDone, room }: OfferProps) {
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
    <Finished
      player={player}
      room={room}
      minutes={offer.minutes}
      foot={
        <>
          {problem === null ? null : (
            <Text level={PROBLEM_LEVEL} tone="danger" accessibilityLiveRegion="polite">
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
        </>
      }
    >
      <TypePicker type={type} onPick={setType} />
    </Finished>
  );
}

type OfferProps = {
  readonly offer: Extract<FinishOffer, { kind: 'offer' }>;
  readonly player: Player;
  readonly onDone: () => void;
  readonly room: PlayerRoom | null;
};

export function FinishView({
  player,
  onDone,
  room = null,
}: {
  readonly player: Player;
  readonly onDone: () => void;
  readonly room?: PlayerRoom | null;
}) {
  const offer: FinishOffer = finishOffer(player);
  const isSaved = useSavedByWatch(player);
  if (offer.kind === 'offer' && !isSaved) {
    return <CheckInOffer offer={offer} player={player} onDone={onDone} room={room} />;
  }
  return (
    <Finished
      player={player}
      room={room}
      minutes={offer.minutes}
      foot={<Button label={PLAYER_COPY.close} onPress={onDone} fullWidth minHeight={BIG_BUTTON} />}
    >
      <Text level={1}>{offer.kind === 'offer' ? WATCH_COPY.savedByWatch : FINISH_COPY.short}</Text>
    </Finished>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  centre: { textAlign: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
});
