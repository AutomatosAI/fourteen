// What the voice says (PRD-009 US-905), as a pure function from the player as it was last looked at
// to the player now. Each look is settled to its own moment first, so what is said is right though
// the screen has not ticked yet, and coming back after a long while says the step now, never the
// ones missed. `cut` stops what is being said in the middle of a word.
//   The words: a step's move and how much of it (what is left, when joined in the middle), "Halfway"
// on a timed move of 40 seconds or more, the last three seconds, a rest with what is next, the
// finish, and in a room who has just finished. A cue that fell due more than CUE_LATE_MS ago is
// dropped. A workout the person finishes early is cut without a word.

import { CUE_LATE_MS } from '../../voice/config';
import { clockEnds, currentStep, playerReducer, secondsLeft, type Player } from '../player';
import { nextMove, stepsOf, type Step } from '../steps';
import { CUE_COPY, timeSaid } from './strings';

export type Finished = Readonly<{ key: string; name: string }>;

/** One look at the workout. */
export type Seen = Readonly<{
  player: Player;
  at: number;
  /** The others in the room who have finished; null with no room read. */
  finished: readonly Finished[] | null;
  /** When the room was read. */
  roomReadAt?: number;
  /** The room had not been read since the voice came to this workout, or came back to it: whoever has
      finished by the next look may have done so long ago. */
  isRoomOld?: boolean;
  /** The person has been away since this look: the next says the step now, whatever it is. */
  away?: boolean;
}>;

export type Cue = Readonly<{
  kind: 'step' | 'half' | 'count' | 'finish' | 'room';
  text: string;
  /** The moment it fell due. */
  due: number;
}>;

export type Said = Readonly<{ cut: boolean; lines: readonly Cue[] }>;

const MS = 1_000;
/** The last three seconds, as what is left. */
const COUNTS: readonly number[] = [3 * MS, 2 * MS, MS];
/** A timed move this long or longer has a "Halfway". */
const HALFWAY_FROM_SECONDS = 40;

const QUIET: Said = Object.freeze({ cut: false, lines: [] });
const CUT: Said = Object.freeze({ cut: true, lines: [] });

const settled = (seen: Seen): Player => playerReducer(seen.player, { type: 'tick', now: seen.at });

function amountOf(step: Step): string {
  if (step.kind === 'rest') return timeSaid(step.seconds);
  return step.move.reps === null ? timeSaid(step.move.seconds ?? 0) : CUE_COPY.reps(step.move.reps);
}

function stepLine(player: Player, at: number): readonly Cue[] {
  const step = currentStep(player);
  if (step === null) return [];
  const under = player.clock !== null && at - player.clock > CUE_LATE_MS;
  const left = under ? secondsLeft(player, at) : null;
  const amount = left === null ? amountOf(step) : CUE_COPY.left(left);
  const next = nextMove(stepsOf(player.workout), player.index)?.move.name ?? null;
  const text =
    step.kind === 'rest' ? CUE_COPY.rest(amount, next) : CUE_COPY.move(step.move.name, amount);
  return [{ kind: 'step', text, due: at }];
}

function marksOf(step: Step): readonly number[] {
  if (step.kind === 'rest') return COUNTS;
  const seconds = step.move.seconds ?? 0;
  return seconds >= HALFWAY_FROM_SECONDS ? [...COUNTS, (seconds * MS) / 2] : COUNTS;
}

/** What is left of the running clock at a look, in milliseconds. */
function leftOf(player: Player, at: number): number | null {
  const end = clockEnds(player);
  return end === null ? null : end - (player.pausedAt ?? at);
}

/** "Halfway" or a count, when the clock has passed it since the last look; only the latest. */
function clockLine(was: Player, wasAt: number, player: Player, at: number): readonly Cue[] {
  const step = currentStep(player);
  const before = leftOf(was, wasAt);
  const left = leftOf(player, at);
  if (step === null || before === null || left === null) return [];
  const passed = marksOf(step).filter((mark) => before > mark && left <= mark);
  if (passed.length === 0) return [];
  const mark = Math.min(...passed);
  if (mark - left > CUE_LATE_MS) return [];
  const count = COUNTS.includes(mark);
  const text = count ? CUE_COPY.count(mark / MS) : CUE_COPY.halfway;
  return [{ kind: count ? 'count' : 'half', text, due: at - (mark - left) }];
}

function roomLine(before: Seen['finished'], now: Seen['finished'], at: number): readonly Cue[] {
  if (before === null || now === null) return [];
  const names = now
    .filter((each) => !before.some((old) => old.key === each.key))
    .map((each) => each.name);
  return names.length === 0 ? [] : [{ kind: 'room', text: CUE_COPY.finished(names), due: at }];
}

/** The workout is over: said once, when it ran to its end a moment ago. */
function ending(was: Player | null, player: Player, at: number): Said {
  if (was === null) return CUT;
  if (was.finishedAt !== null) return QUIET;
  const end = player.finishedAt ?? at;
  const ran = player.index >= stepsOf(player.workout).length;
  if (!ran || at - end > CUE_LATE_MS) return CUT;
  return { cut: true, lines: [{ kind: 'finish', text: CUE_COPY.finish, due: end }] };
}

/** The same running workout as the last look: the new step, or what its clock has passed. */
function running(same: Seen, player: Player, now: Seen): Said {
  const was = settled(same);
  // who finished while the person was away is old news
  const room = same.away || same.isRoomOld ? [] : roomLine(same.finished, now.finished, now.at);
  const moved = same.away || was.index !== player.index || was.pausedAt !== null;
  if (moved) return { cut: true, lines: [...stepLine(player, now.at), ...room] };
  return { cut: false, lines: [...clockLine(was, same.at, player, now.at), ...room] };
}

export function cuesFor(before: Seen | null, now: Seen): Said {
  const player = settled(now);
  const same = before !== null && before.player.startedAt === player.startedAt ? before : null;
  if (player.finishedAt !== null) {
    return ending(same === null ? null : settled(same), player, now.at);
  }
  if (player.pausedAt !== null) {
    return same === null || settled(same).pausedAt === null ? CUT : QUIET;
  }
  if (same === null) return { cut: true, lines: stepLine(player, now.at) };
  return running(same, player, now);
}
