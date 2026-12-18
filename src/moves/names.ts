// Which names a workout's moves are looked up by, and which answer is whose (PRD-004 US-414). A name
// is compared as the kilos store keeps it (moveKey, src/lifted/lifted.ts), which is how the server's
// list reads it, so "Squats" in two parts is asked for once. Pure.

import type { Workout } from '../book/content';
import { moveKey } from '../lifted/lifted';
import { MOVES_MOST, type MoveHelp } from './schemas';

/** The workout's move names, each once, in the order they come. */
export function namesOf(workout: Workout): readonly string[] {
  const names = workout.parts.flatMap((part) => part.moves.map((move) => move.name));
  const first = names.filter(
    (name, at) => names.findIndex((other) => moveKey(other) === moveKey(name)) === at,
  );
  return first.slice(0, MOVES_MOST);
}

/** What there is for the move; null when there is nothing. */
export function helpFor(moves: readonly MoveHelp[], name: string): MoveHelp | null {
  return moves.find((move) => moveKey(move.name) === moveKey(name)) ?? null;
}
