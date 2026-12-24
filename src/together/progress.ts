// How far the person is, as the room is told it (docs/api.md, POST /v1/together/{id}/progress), read
// from the player: the move they are on by number, rounds counted (a rest belongs to the move before
// it), and whether they are going, paused, done or stopped. Done is the workout run to its end;
// ended before that, or put away, is stopped. Nothing else of the workout leaves: no move skipped,
// no kilo. Pure.

import { moveCount, stepsOf } from '../workouts/steps';
import type { Player } from '../workouts/player';
import type { RoomLink } from './link';
import type { Progress } from './schemas';

/** The number of the move on screen, or of the one the rest or the end came after. */
function moveAt(player: Player): number {
  const steps = stepsOf(player.workout);
  for (let at = Math.min(player.index, steps.length - 1); at >= 0; at -= 1) {
    const step = steps[at];
    if (step !== undefined && step.kind === 'move') return step.number;
  }
  return 0;
}

export function progressOf(player: Player): Progress {
  if (player.finishedAt !== null) {
    const ran = player.index >= stepsOf(player.workout).length;
    return ran
      ? { state: 'done', step: moveCount(player.workout) }
      : { state: 'stopped', step: moveAt(player) };
  }
  return { state: player.pausedAt === null ? 'going' : 'paused', step: moveAt(player) };
}

/** Done and stopped are for good: the server changes nothing after either. */
export function isEnd(progress: Progress): boolean {
  return progress.state === 'done' || progress.state === 'stopped';
}

export function sameProgress(a: Progress | null, b: Progress | null): boolean {
  if (a === null || b === null) return a === b;
  return a.state === b.state && a.step === b.step;
}

/**
 * The room's workout, on whichever device it is: the one on this phone, or the one the person's watch
 * has (src/watch). Another than the room's, or null, when neither has it.
 */
export function roomsPlayer(
  link: RoomLink | null,
  own: Player | null,
  onWatch: Player | null,
): Player | null {
  const itIs = (player: Player | null) =>
    player !== null && link !== null && player.startedAt === link.startedAt;
  return !itIs(own) && itIs(onWatch) ? onWatch : own;
}

/**
 * What to tell the room now; null for nothing. With the room's own player under way, how far it is;
 * with that player gone (checked in, put away, or another started), the end it reached, else
 * stopped where it was.
 */
export function toTell(link: RoomLink | null, player: Player | null): Progress | null {
  if (link === null || link.closed || link.startedAt === null) return null;
  if (player !== null && player.startedAt === link.startedAt) return progressOf(player);
  if (link.last !== null && isEnd(link.last)) return link.last;
  return { state: 'stopped', step: link.last?.step ?? 0 };
}
