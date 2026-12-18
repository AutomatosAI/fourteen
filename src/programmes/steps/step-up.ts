// What a programme's session is at its step (PRD-004 US-412), worked out on the phone from the
// programme alone: at step S a move does its reps and S times `stepUp.reps`, or its seconds and S
// times `stepUp.seconds`, and every part has a round more for each step in `extraRoundAt` reached.
// Never past what a workout may hold (docs/api.md, Workouts, recipes and the book). Step 0 is the
// session as Trainer wrote it. Pure.

import type { Move, Part, Workout } from '../../book/content';
import type { Programme, StepUp } from '../content';

export const REPS_MOST = 100;
export const SECONDS_MOST = 1_800;
export const ROUNDS_MOST = 10;

/** The highest step a programme's session reaches: one a week after the first. */
export function topStep(programme: Pick<Programme, 'weeks'>): number {
  return programme.weeks - 1;
}

/** A step kept on the phone, held to what the programme has. */
export function stepWithin(programme: Pick<Programme, 'weeks'>, step: number): number {
  return Math.min(topStep(programme), Math.max(0, Math.trunc(step)));
}

function moveAt(move: Move, stepUp: StepUp, step: number): Move {
  if (move.reps !== null) {
    return { ...move, reps: Math.min(REPS_MOST, move.reps + step * stepUp.reps) };
  }
  const seconds = move.seconds ?? 0;
  return { ...move, seconds: Math.min(SECONDS_MOST, seconds + step * stepUp.seconds) };
}

function partAt(part: Part, stepUp: StepUp, step: number): Part {
  const extra = stepUp.extraRoundAt.filter((at) => at <= step).length;
  return {
    ...part,
    rounds: Math.min(ROUNDS_MOST, part.rounds + extra),
    moves: part.moves.map((move) => moveAt(move, stepUp, step)),
  };
}

/** The session as the player opens it at a step; null when the programme has no such session. */
export function sessionAt(programme: Programme, session: number, step: number): Workout | null {
  const written = programme.sessions[session];
  if (written === undefined) return null;
  const at = stepWithin(programme, step);
  return { ...written, parts: written.parts.map((part) => partAt(part, programme.stepUp, at)) };
}
