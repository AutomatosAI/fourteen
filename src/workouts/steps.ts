// A workout as the player walks it (PRD-002 US-204): one step at a time, each move of each round
// of each part in order, and the rest after a move as a step of its own (none after the very last
// move). Pure.

import type { Move, PartName, Workout } from '../book/content';

export type MoveStep = Readonly<{
  kind: 'move';
  move: Move;
  part: PartName;
  round: number;
  rounds: number;
  /** Which move this is of the whole workout, from 1, and how many there are. */
  number: number;
}>;

export type RestStep = Readonly<{ kind: 'rest'; seconds: number }>;

export type Step = MoveStep | RestStep;

/** Every step of the workout, in order. */
export function stepsOf(workout: Workout): readonly Step[] {
  const moves = workout.parts.flatMap((part) =>
    Array.from({ length: part.rounds }, (_, at) => at + 1).flatMap((round) =>
      part.moves.map((move) => ({ move, part: part.part, round, rounds: part.rounds })),
    ),
  );
  return moves.flatMap((each, index): Step[] => {
    const step: MoveStep = { kind: 'move', ...each, number: index + 1 };
    const last = index === moves.length - 1;
    return each.move.rest > 0 && !last ? [step, { kind: 'rest', seconds: each.move.rest }] : [step];
  });
}

/** How many moves the workout has, rounds counted. */
export function moveCount(workout: Workout): number {
  return stepsOf(workout).filter((step) => step.kind === 'move').length;
}

/** How long a step's clock runs, in seconds; null for a move counted in reps (ticked by hand). */
export function clockSeconds(step: Step): number | null {
  return step.kind === 'rest' ? step.seconds : step.move.seconds;
}

/** The next move after a step, for "Next"; null when it is the last. */
export function nextMove(steps: readonly Step[], index: number): MoveStep | null {
  return steps.slice(index + 1).find((step): step is MoveStep => step.kind === 'move') ?? null;
}
