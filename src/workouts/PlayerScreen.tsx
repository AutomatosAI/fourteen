// The workout player (PRD-002 US-204; routes.workoutPlayer), full screen over the tabs: where it
// is (move 4 of 24, the part and round), Pause, the step itself (PlayerStep.tsx), "Stop if
// anything hurts." always in sight, and one big button: Done on a move in reps, Skip on a timed
// move, Skip the rest on a rest, Carry on while paused. "Finish now" ends it early, after asking.
// The state is the phone's (use-player.ts, kept in the encrypted store): the clock is worked out
// from kept times, so a locked phone or a closed app loses nothing. The screen stays awake while a
// workout runs (expo-keep-awake, linked through the `expo` package). Each new step is told to
// VoiceOver once. Once it ends, the finish (FinishView.tsx). A workout done in a room has one line
// more, how far each person is (src/together); the player itself knows nothing of rooms. One the
// person's watch has is shown and acted on the same way, by asking the watch (src/watch).

import { useKeepAwake } from 'expo-keep-awake';
import Pause from 'lucide-react-native/icons/pause';
import Play from 'lucide-react-native/icons/play';
import TriangleAlert from 'lucide-react-native/icons/triangle-alert';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useMoveHelp } from '../moves/use-moves';
import { routes } from '../navigation/routes';
import { useGoBack } from '../navigation/use-go-back';
import { RoomLine } from '../together/RoomLine';
import { usePlayerRoom, type PlayerRoom } from '../together/use-player-room';
import { useTokens } from '../styles/theme';
import { OnWatchLine } from '../watch/OnWatchLine';
import {
  actOnShown as actOnWorkout,
  useNoPlayerWords,
  useOnWatch,
  useShownPlayer,
} from '../watch/shown-player';
import {
  Button,
  EmptyState,
  IconButton,
  KeyboardLift,
  Screen,
  Sheet,
  Text,
  useAnnounce,
} from '../ui';
import { ICON_STROKE } from '../ui/paint';
import { FinishView } from './FinishView';
import { BIG_BUTTON, CLOCK_REDRAW_MS } from './layout';
import { clockEnds, currentStep, secondsLeft, shareLeft, type Player } from './player';
import { PlayerFoot } from './PlayerFoot';
import { PlayerStep } from './PlayerStep';
import { moveCount, nextMove, stepsOf, type Step } from './steps';
import { PLAYER_COPY } from './strings';
import { useWorkoutVoice } from './voice/use-workout-voice';
import { VoiceButton } from './voice/VoiceButton';
import { putAwayWorkout, useClock } from './use-player';
import { ITEM_COPY } from '../book/strings';

const STOP_ICON = 18;
const BAR_HEIGHT = 48;
/** The foot reaches the bottom of the screen and keeps its own room there (PlayerFoot.tsx). */
const ABOVE_THE_FOOT = ['top', 'left', 'right'] as const;

function KeepAwake() {
  useKeepAwake();
  return null;
}

function mainAction(step: Step, paused: boolean) {
  if (paused) return { label: PLAYER_COPY.resume, type: 'resume' as const };
  if (step.kind === 'rest') return { label: PLAYER_COPY.skipRest, type: 'skip' as const };
  return step.move.reps === null
    ? { label: PLAYER_COPY.skip, type: 'skip' as const }
    : { label: PLAYER_COPY.done, type: 'done' as const };
}

function said(step: Step, next: string | null): string {
  if (step.kind === 'rest') return PLAYER_COPY.restSaid(step.seconds, next);
  const amount =
    step.move.reps === null
      ? ITEM_COPY.seconds(step.move.seconds ?? 0)
      : ITEM_COPY.reps(step.move.reps);
  return PLAYER_COPY.moveSaid(step.move.name, amount);
}

function where(player: Player, step: Step): string {
  const steps = stepsOf(player.workout);
  const upcoming = nextMove(steps, player.index);
  const total = moveCount(player.workout);
  if (step.kind === 'rest') return PLAYER_COPY.position(upcoming?.number ?? total, total);
  const part = ITEM_COPY.parts[step.part];
  const round = step.rounds > 1 ? ` · ${PLAYER_COPY.round(step.round, step.rounds)}` : '';
  return `${PLAYER_COPY.position(step.number, total)} · ${part}${round}`;
}

function FinishAsk({ open, onClose }: Readonly<{ open: boolean; onClose: () => void }>) {
  const { spacing } = useTokens();
  return (
    <Sheet visible={open} onClose={onClose}>
      <View style={{ gap: spacing.space4, padding: spacing.space4 }}>
        <Text variant="title" level={3} accessibilityRole="header">
          {PLAYER_COPY.finishTitle}
        </Text>
        <Text level={4}>{PLAYER_COPY.finishBody}</Text>
        <Button
          label={PLAYER_COPY.finishConfirm}
          onPress={() => {
            onClose();
            actOnWorkout((now) => ({ type: 'finish', now }));
          }}
          fullWidth
        />
        <Button label={PLAYER_COPY.finishCancel} variant="ghost" onPress={onClose} fullWidth />
      </View>
    </Sheet>
  );
}

/** Always in sight, whatever the step. */
function StopLine() {
  const { colours, spacing } = useTokens();
  return (
    <View style={[styles.stop, { gap: spacing.space2 }]}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <TriangleAlert size={STOP_ICON} color={colours.warning} strokeWidth={ICON_STROKE} />
      </View>
      <Text level={3} tone="warning" weight={600} style={styles.grow}>
        {PLAYER_COPY.stop}
      </Text>
    </View>
  );
}

type LiveProps = Readonly<{ player: Player; step: Step; room: PlayerRoom | null }>;

function Live({ player, step, room }: LiveProps) {
  const { spacing } = useTokens();
  const [asking, setAsking] = useState(false);
  const paused = player.pausedAt !== null;
  const now = useClock(!paused, CLOCK_REDRAW_MS);
  const ends = clockEnds(player);
  useEffect(() => {
    if (!paused && ends !== null && ends <= now) actOnWorkout((at) => ({ type: 'tick', now: at }));
  }, [paused, ends, now]);
  const steps = stepsOf(player.workout);
  const next = nextMove(steps, player.index);
  useAnnounce(said(step, next?.move.name ?? null), true, { occasion: player.index });
  const action = mainAction(step, paused);
  const helpFor = useMoveHelp(player.workout);
  return (
    <View style={styles.grow}>
      {paused ? null : <KeepAwake />}
      <View style={[styles.bar, { gap: spacing.space2, paddingLeft: spacing.space4 }]}>
        <Text variant="eyebrow" tone="muted" style={styles.grow}>
          {paused ? PLAYER_COPY.paused : where(player, step)}
        </Text>
        <VoiceButton />
        <IconButton
          icon={paused ? Play : Pause}
          accessibilityLabel={paused ? PLAYER_COPY.resume : PLAYER_COPY.pause}
          onPress={() => actOnWorkout((at) => ({ type: paused ? 'resume' : 'pause', now: at }))}
          variant="outline"
          round
        />
        <Button
          label={PLAYER_COPY.finish}
          variant="ghost"
          size="sm"
          onPress={() => setAsking(true)}
        />
      </View>
      <OnWatchLine />
      {room === null ? null : (
        <RoomLine marks={room.marks} stale={room.stale} groupId={room.groupId} />
      )}
      <KeyboardLift>
        <ScrollView
          style={styles.grow}
          contentContainerStyle={{
            paddingHorizontal: spacing.space4,
            paddingTop: spacing.space1,
            paddingBottom: spacing.space5,
          }}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
        >
          <PlayerStep
            key={player.index}
            step={step}
            left={secondsLeft(player, now)}
            share={shareLeft(player, now)}
            next={next}
            startedAt={player.startedAt}
            help={step.kind === 'rest' ? null : helpFor(step.move.name)}
          />
        </ScrollView>
      </KeyboardLift>
      <PlayerFoot>
        <StopLine />
        <Button
          label={action.label}
          onPress={() =>
            actOnWorkout((at) =>
              action.type === 'resume'
                ? { type: 'resume', now: at }
                : { type: action.type, now: at, step: player.index },
            )
          }
          fullWidth
          minHeight={BIG_BUTTON}
        />
      </PlayerFoot>
      <FinishAsk open={asking} onClose={() => setAsking(false)} />
    </View>
  );
}

export function PlayerScreen() {
  const player = useShownPlayer();
  const onWatch = useOnWatch();
  const noneWords = useNoPlayerWords();
  const goBack = useGoBack(routes.workouts);
  const room = usePlayerRoom(player);
  // the watch says when its workout is over, and there is none to show from then on
  useWorkoutVoice(player ?? onWatch, room);
  const done = () => {
    putAwayWorkout();
    goBack();
  };
  if (player === null) {
    return (
      <Screen padding="space4">
        <EmptyState
          title={noneWords}
          action={{ label: PLAYER_COPY.backToWorkouts, onPress: goBack }}
        />
      </Screen>
    );
  }
  const step = currentStep(player);
  if (step === null) {
    return (
      <Screen edges={ABOVE_THE_FOOT}>
        <FinishView player={player} onDone={done} room={room} />
      </Screen>
    );
  }
  return (
    <Screen edges={ABOVE_THE_FOOT} width="full">
      <Live player={player} step={step} room={room} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  stop: { flexDirection: 'row', alignItems: 'center' },
  bar: { flexDirection: 'row', alignItems: 'center', minHeight: BAR_HEIGHT },
});
