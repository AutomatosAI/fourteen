// One step of the workout player, big (PRD-002 US-204, PRD-008): a move's name very large, its reps
// on a raised face or its countdown on the dial (Dial.tsx: the count is one image to VoiceOver, read
// by its label), the note, the kilos used on a move of the main part (kept on this phone only), and
// what is next, small. Last, below all of it, how to do the move where there is a picture or steps
// (MoveHelpView.tsx, PRD-004 US-414): nothing above moves when it arrives. A rest is "Rest" and its
// dial. A short or narrow screen has the smaller dial and name; every word is Text that grows with
// Dynamic Type and wraps.

import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { KilosField } from '../lifted/KilosField';
import { MoveHelpView } from '../moves/MoveHelpView';
import type { MoveHelp } from '../moves/schemas';
import { PLAYER_TITLES } from '../styles/fourteen-type';
import { useTokens } from '../styles/theme';
import { WhoSees } from '../today/WhoSees';
import { Card, Text } from '../ui';
import { CountFace, Dial } from './Dial';
import { PLAYER_SIZES, playerSizeFor } from './dial-model';
import type { MoveStep, Step } from './steps';
import { PLAYER_COPY } from './strings';

function usePlayerSize() {
  return playerSizeFor(useWindowDimensions());
}

function Title({ words }: { readonly words: string }) {
  const size = usePlayerSize();
  return (
    <Text
      variant="title"
      level={1}
      accessibilityRole="header"
      style={[PLAYER_TITLES[size], styles.centre]}
    >
      {words}
    </Text>
  );
}

type ClockProps = Readonly<{ seconds: number; share: number; refills: boolean }>;

function Clock({ seconds, share, refills }: ClockProps) {
  return (
    <Dial
      size={PLAYER_SIZES[usePlayerSize()].dial}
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
  const { reps } = PLAYER_SIZES[usePlayerSize()];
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

export function PlayerStep({ step, left, share, next, startedAt, help }: PlayerStepProps) {
  const { spacing } = useTokens();
  const nextWords = next === null ? PLAYER_COPY.last : PLAYER_COPY.next(next.move.name);
  if (step.kind === 'rest') {
    return (
      <View style={{ gap: spacing.space5 }}>
        <Title words={PLAYER_COPY.rest} />
        <Clock seconds={left ?? step.seconds} share={share ?? 1} refills />
        <Text level={1} weight={600} style={styles.centre}>
          {nextWords}
        </Text>
      </View>
    );
  }
  return (
    <View style={{ gap: spacing.space5 }}>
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
        {nextWords}
      </Text>
      {help === null ? null : (
        <Card>
          <MoveHelpView help={help} />
        </Card>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  centre: { textAlign: 'center' },
});
