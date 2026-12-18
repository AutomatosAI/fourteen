// One step of the workout player, big (PRD-002 US-204): a move's name very large, its reps or its
// countdown huge in the dot numerals (for 48 pt and up: one image to VoiceOver, read by its
// label), the note, the kilos used on a move of the main part (kept on this phone only), and what
// is next, small. Last, below all of it, how to do the move where there is a picture or steps
// (MoveHelpView.tsx, PRD-004 US-414): nothing above moves when it arrives. A rest is "Rest" and its countdown. Nothing moves on screen but the count, so
// Reduce Motion has nothing to stop; every word is Text that grows with Dynamic Type and wraps.

import { StyleSheet, View } from 'react-native';

import { KilosField } from '../lifted/KilosField';
import { MoveHelpView } from '../moves/MoveHelpView';
import type { MoveHelp } from '../moves/schemas';
import { DotNumber } from '../today/DotNumber';
import { useTokens } from '../styles/theme';
import { Text } from '../ui';
import type { MoveStep, Step } from './steps';
import { PLAYER_COPY } from './strings';

/** The dots' pitch by digits: as big as fits a phone's width. */
function pitchFor(value: number): number {
  const digits = String(Math.max(0, Math.round(value))).length;
  if (digits <= 2) return 14;
  return digits === 3 ? 11 : 9;
}

function Count({ value, label, unit }: Readonly<{ value: number; label: string; unit: string }>) {
  const { spacing } = useTokens();
  return (
    <View style={[styles.count, { gap: spacing.space2 }]}>
      <DotNumber value={value} accessibilityLabel={label} pitch={pitchFor(value)} />
      <Text level={3} tone="muted" accessibilityElementsHidden importantForAccessibility="no">
        {unit}
      </Text>
    </View>
  );
}

function MoveCount({ step, left }: Readonly<{ step: MoveStep; left: number | null }>) {
  const { move } = step;
  if (move.reps !== null) {
    return (
      <Count
        value={move.reps}
        label={PLAYER_COPY.repsLabel(move.reps, move.name)}
        unit={PLAYER_COPY.reps(move.reps)}
      />
    );
  }
  const seconds = left ?? move.seconds ?? 0;
  return (
    <Count
      value={seconds}
      label={PLAYER_COPY.secondsLeft(seconds)}
      unit={PLAYER_COPY.secondsWord}
    />
  );
}

export type PlayerStepProps = {
  readonly step: Step;
  /** Seconds left on the clock; null for a move in reps. */
  readonly left: number | null;
  readonly next: MoveStep | null;
  readonly startedAt: number;
  /** The move's picture and steps, when there are any; never drawn on a rest. */
  readonly help: MoveHelp | null;
};

export function PlayerStep({ step, left, next, startedAt, help }: PlayerStepProps) {
  const { spacing } = useTokens();
  const nextWords = next === null ? PLAYER_COPY.last : PLAYER_COPY.next(next.move.name);
  if (step.kind === 'rest') {
    const seconds = left ?? step.seconds;
    return (
      <View style={{ gap: spacing.space5 }}>
        <Text variant="title" level={1} accessibilityRole="header">
          {PLAYER_COPY.rest}
        </Text>
        <Count
          value={seconds}
          label={PLAYER_COPY.secondsLeft(seconds)}
          unit={PLAYER_COPY.secondsWord}
        />
        <Text level={3}>{nextWords}</Text>
      </View>
    );
  }
  return (
    <View style={{ gap: spacing.space5 }}>
      <Text variant="title" level={1} accessibilityRole="header">
        {step.move.name}
      </Text>
      <MoveCount step={step} left={left} />
      {step.move.note === null ? null : <Text level={2}>{step.move.note}</Text>}
      {step.part === 'main' ? <KilosField move={step.move.name} startedAt={startedAt} /> : null}
      <Text level={4} tone="muted">
        {nextWords}
      </Text>
      {help === null ? null : <MoveHelpView help={help} />}
    </View>
  );
}

const styles = StyleSheet.create({
  count: { flexDirection: 'row', alignItems: 'flex-end', flexWrap: 'wrap' },
});
