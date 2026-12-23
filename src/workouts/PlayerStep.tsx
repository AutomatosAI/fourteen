// One step of the workout player, big (PRD-002 US-204, PRD-008): a move's name very large, its reps
// on a raised face or its countdown on the dial (Dial.tsx: the count is one image to VoiceOver, read
// by its label), the note, the kilos used on a move of the main part (kept on this phone only), and
// what is next, small. Last, below all of it, how to do the move where there is a picture or steps
// (MoveHelpView.tsx, PRD-004 US-414): nothing above moves when it arrives. A rest is "Rest" and its
// dial. A short or narrow screen has the smaller dial and name, and a wider one larger ones, with the
// picture and steps beside them when wide (player-stage.ts); every word is Text that grows with
// Dynamic Type and wraps.

import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { KilosField } from '../lifted/KilosField';
import { MoveHelpView } from '../moves/MoveHelpView';
import { PictureRoom } from '../moves/picture-room';
import type { MoveHelp } from '../moves/schemas';
import { useTokens } from '../styles/theme';
import { WhoSees } from '../today/WhoSees';
import { Card, Text } from '../ui';
import { CountFace, Dial } from './Dial';
import { playerStage, type PlayerStage } from './player-stage';
import type { MoveStep, Step } from './steps';
import { PLAYER_COPY } from './strings';

function usePlayerStage(): PlayerStage {
  return playerStage(useWindowDimensions());
}

/** The step held to its widest, in the middle of the screen; nothing on a phone. */
const held = ({ most }: PlayerStage) =>
  most === null ? null : ({ width: '100%', maxWidth: most, alignSelf: 'center' } as const);

function Title({ words }: { readonly words: string }) {
  const { title } = usePlayerStage();
  return (
    <Text variant="title" level={1} accessibilityRole="header" style={[title, styles.centre]}>
      {words}
    </Text>
  );
}

type ClockProps = Readonly<{ seconds: number; share: number; refills: boolean }>;

function Clock({ seconds, share, refills }: ClockProps) {
  return (
    <Dial
      size={usePlayerStage().size.dial}
      share={share}
      refills={refills}
      value={seconds}
      label={PLAYER_COPY.secondsLeft(seconds)}
      unit={PLAYER_COPY.secondsWord}
    />
  );
}

type MoveCountProps = Readonly<{ step: MoveStep; left: number | null; share: number | null }>;

function MoveCount({ step, left, share }: MoveCountProps) {
  const { move } = step;
  const { reps } = usePlayerStage().size;
  if (move.reps !== null) {
    return (
      <CountFace
        size={reps}
        value={move.reps}
        label={PLAYER_COPY.repsLabel(move.reps, move.name)}
        unit={PLAYER_COPY.reps(move.reps)}
      />
    );
  }
  return <Clock seconds={left ?? move.seconds ?? 0} share={share ?? 1} refills={false} />;
}

export type PlayerStepProps = {
  readonly step: Step;
  /** Seconds left on the clock; null for a move in reps. */
  readonly left: number | null;
  /** How much of the clock is left, 1 to 0; null for a move in reps. */
  readonly share: number | null;
  readonly next: MoveStep | null;
  readonly startedAt: number;
  /** The move's picture and steps, when there are any; never drawn on a rest. */
  readonly help: MoveHelp | null;
};

type MoveWordsProps = MoveCountProps & Readonly<{ next: string; startedAt: number }>;

/** The move itself: its name, its count, the note, the kilos and what is next. */
function MoveWords({ step, left, share, next, startedAt }: MoveWordsProps) {
  const { spacing } = useTokens();
  return (
    <>
      <Title words={step.move.name} />
      <MoveCount step={step} left={left} share={share} />
      {step.move.note === null ? null : (
        <Text level={1} weight={500} style={styles.centre}>
          {step.move.note}
        </Text>
      )}
      {step.part === 'main' ? (
        <View style={{ gap: spacing.space2 }}>
          <KilosField move={step.move.name} startedAt={startedAt} />
          <WhoSees seen="you" />
        </View>
      ) : null}
      <Text level={1} weight={600} tone="muted" style={styles.centre}>
        {next}
      </Text>
    </>
  );
}

export function PlayerStep(props: PlayerStepProps) {
  const stage = usePlayerStage();
  // across a room the move's picture may stand as tall as the dial
  const room = stage.layout === 'phone' ? null : stage.size.dial.disc;
  return (
    <PictureRoom.Provider value={room}>
      <StepBody {...props} stage={stage} />
    </PictureRoom.Provider>
  );
}

type StepBodyProps = PlayerStepProps & Readonly<{ stage: PlayerStage }>;

function StepBody({ step, left, share, next, startedAt, help, stage }: StepBodyProps) {
  const { spacing } = useTokens();
  const beside = stage.layout === 'beside';
  const nextWords = next === null ? PLAYER_COPY.last : PLAYER_COPY.next(next.move.name);
  if (step.kind === 'rest') {
    return (
      <View style={[{ gap: spacing.space5 }, held(stage)]}>
        <Title words={PLAYER_COPY.rest} />
        <Clock seconds={left ?? step.seconds} share={share ?? 1} refills />
        <Text level={1} weight={600} style={styles.centre}>
          {nextWords}
        </Text>
      </View>
    );
  }
  // one tree at every width, so a turn keeps what is typed in the kilos' field
  return (
    <View style={[{ gap: spacing.space5 }, held(stage), beside ? styles.across : null]}>
      <View style={[{ gap: spacing.space5 }, beside ? styles.half : null]}>
        <MoveWords step={step} left={left} share={share} next={nextWords} startedAt={startedAt} />
      </View>
      {help === null ? null : (
        <Card style={beside ? styles.half : undefined}>
          <MoveHelpView help={help} />
        </Card>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  centre: { textAlign: 'center' },
  across: { flexDirection: 'row', alignItems: 'flex-start' },
  half: { flex: 1, minWidth: 0 },
});
