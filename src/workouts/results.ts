// What a finished workout came to (PRD-004 US-412), read from the player's state alone: a hit is one
// that reached its end with no move skipped and was not ended early; and for each move of the main
// part, whether every round of it was done at the full reps (or the full time), which the kilos keep
// beside them (src/lifted). A rest skipped changes neither. Pure.

import { moveKey, type MoveResult } from '../lifted/lifted';
import type { Player } from './player';
import { stepsOf } from './steps';

/** Finished on its own last step with no move skipped. */
export function isHit(player: Player): boolean {
  if (player.finishedAt === null || player.skipped.length > 0) return false;
  return player.index >= stepsOf(player.workout).length;
}

/** Each move of the main part, once, by the name its kilos are kept by. */
export function moveResults(player: Player): readonly MoveResult[] {
  const main = stepsOf(player.workout).flatMap((step, index) =>
    step.kind === 'move' && step.part === 'main' ? [{ key: moveKey(step.move.name), index }] : [],
  );
  const done = (index: number) => index < player.index && !player.skipped.includes(index);
  return [...new Set(main.map((each) => each.key))].map((name) => ({
    name,
    full: main.filter((each) => each.key === name).every((each) => done(each.index)),
  }));
}
