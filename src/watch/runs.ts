// The workout under way, between the two devices (docs/watch-link.md, Either way): which has it, and
// which of two states of it stands. `run`, `turn`, `rev` and `writer` are kept here, beside the player
// and never in it, so the iPhone's player (src/workouts) is the one it always was. The writer is said by
// the device the workout began on and stays; only one that could not be told is put right later. A change
// on the iPhone is told from a clock that ran out by the player's own `touchedAt`, which only the person
// moves: a clock is worked out on both devices from the same moments and is never sent. Pure: each step
// answers a new value, and every moment and id is handed in.

import { localDateOf } from '../lib/local-day';
import { isStale, type Player } from '../workouts/player';
import type { Finish, Runs } from './kept';
import type { Body } from './messages';
import { StateSchema } from './messages-bodies';
import { claimOf, FACTS_MOST, newestOf, standing } from './messages-rules';

type State = Body<'state'>;
type By = State['writer'];
type Now = NonNullable<Runs['now']>;

/** What a change means for the watch: a state to send, a context without one, or nothing. */
export type Said = 'state' | 'context' | 'nothing';
export type Step = Readonly<{ runs: Runs; say: Said }>;

const same = (runs: Runs): Step => ({ runs, say: 'nothing' });

const pastOf = (runs: Runs, run: string) => runs.past.find((each) => each.run === run);

/** How far a run got, newest last; `taken` once a finish of it from the watch has been kept. */
export function withPast(runs: Runs, run: string, turn: number, taken = false): Runs {
  const was = pastOf(runs, run);
  const next = {
    run,
    turn: Math.max(turn, was?.turn ?? 0),
    taken: taken || was?.taken === true,
  };
  return {
    ...runs,
    past: [...runs.past.filter((each) => each.run !== run), next].slice(-FACTS_MOST),
  };
}

/** The state as it crosses; null for a player this version of the link cannot carry. */
function stateOf(beside: Omit<State, 'player'>, player: Player) {
  const { run, turn, rev, writer } = beside;
  const read = StateSchema.safeParse({ run, turn, rev, writer, player });
  return read.success ? read.data : null;
}

/** The state with one change more, and a name for its words when it had none. */
const again = (state: State, by: By): State => ({
  ...state,
  rev: state.rev + 1,
  writer: state.writer ?? by,
});

function owned(runs: Runs, state: State | null): Step {
  if (state === null) return { runs: { ...runs, now: null }, say: 'context' };
  const now: Now = { owner: 'phone', state };
  return { runs: withPast({ ...runs, now }, state.run, state.turn), say: 'state' };
}

/** Whether the iPhone's player is the one this state is of. */
const isOf = (now: Runs['now'], player: Player): now is Now =>
  now !== null && now.owner === 'phone' && now.state.player.startedAt === player.startedAt;

const changed = (was: State['player'], player: Player): boolean =>
  was.touchedAt !== player.touchedAt ||
  was.finishedAt !== player.finishedAt ||
  was.skipped.length !== player.skipped.length ||
  was.pausedAt !== player.pausedAt;

/**
 * The iPhone's own player as it is now: a workout begun, one changed by the person or ended, or one put
 * away. A finish stays to be sent until another begins or its day is over (`stateToSend`), and one the
 * watch had, shown here for its check-in, is not the iPhone's to send. `by` is whose words it is, as far
 * as the iPhone can tell now.
 */
export function withPlayer(runs: Runs, player: Player | null, by: By, uuid: () => string): Step {
  const { now } = runs;
  if (player === null) {
    const ends = now?.owner === 'phone' && now.state.player.finishedAt === null;
    return ends ? { runs: { ...runs, now: null }, say: 'context' } : same(runs);
  }
  if (runs.shown?.startedAt === player.startedAt) return same(runs);
  if (isOf(now, player)) {
    if (!changed(now.state.player, player)) return same(runs);
    return owned(runs, stateOf(again(now.state, by), player));
  }
  // one that had ended before this began is not a workout starting
  if (player.finishedAt !== null) return same(runs);
  return owned(runs, stateOf({ run: uuid(), turn: 1, rev: 0, writer: by }, player));
}

/** The iPhone's own workout going, while nobody can yet be named for its words. */
export function unnamed({ now }: Runs): Player | null {
  const isUnnamed =
    now?.owner === 'phone' && now.state.writer === null && now.state.player.finishedAt === null;
  return isUnnamed ? now.state.player : null;
}

/** Whose words it is, learned after it began (its room or the book read late): the state goes again. */
export function withWriter(runs: Runs, by: By): Step {
  const { now } = runs;
  if (now === null || by === null || unnamed(runs) === null) return same(runs);
  return owned(runs, again(now.state, by));
}

/** A workout begun here a moment ago: carrying the watch's on, or anything done in one, is not. */
export function begun({ now }: Runs): Player | null {
  const isFirst = now?.owner === 'phone' && now.state.turn === 1 && now.state.rev === 0;
  return isFirst ? now.state.player : null;
}

/** The iPhone took this one over from the watch: it did not begin here. */
export function isCarriedOn({ now }: Runs, player: Player): boolean {
  return now !== null && now.state.turn > 1 && now.state.player.startedAt === player.startedAt;
}

/** What a state from the watch comes to. */
export type HeardState = Readonly<{
  runs: Runs;
  /** taken: it stands. back: the iPhone's stands, and is sent back. nothing: as it was. */
  came: 'taken' | 'back' | 'nothing';
  /** The iPhone had this workout under way and has it no more: its player is put away. */
  gaveWay: number | null;
}>;

function took(runs: Runs, state: State): HeardState {
  const { now } = runs;
  const lost = now?.owner === 'phone' && now.state.player.finishedAt === null;
  return {
    runs: withPast({ ...runs, now: { owner: 'watch', state } }, state.run, state.turn),
    came: 'taken',
    gaveWay: lost ? now.state.player.startedAt : null,
  };
}

export function withHeard(runs: Runs, state: State): HeardState {
  const nothing: HeardState = { runs, came: 'nothing', gaveWay: null };
  const { now } = runs;
  if (now === null) {
    // the iPhone carried this one on and has put it away since
    return (pastOf(runs, state.run)?.turn ?? 0) > state.turn ? nothing : took(runs, state);
  }
  const which = now.owner === 'watch' ? newestOf : standing;
  const stands = which(claimOf(now.state), claimOf(state));
  if (stands === 'got') return took(runs, state);
  return stands === 'held' && now.owner === 'phone' ? { ...nothing, came: 'back' } : nothing;
}

/** The watch says it has no workout: the one it had is not shown any more. */
export function withoutWatchs(runs: Runs): Runs {
  return runs.now?.owner === 'watch' ? { ...runs, now: null } : runs;
}

/** Carry on here: the watch's workout is the iPhone's, one turn on; null when there is none. */
export function carriedOn(runs: Runs, at: number): Readonly<{ runs: Runs; player: Player }> | null {
  const state = watchs(runs, at);
  if (state === null || state.player.finishedAt !== null) return null;
  const taken: State = { ...state, turn: state.turn + 1, rev: 0 };
  return { runs: owned(runs, taken).runs, player: taken.player };
}

/** The watch's workout, while it is one to show. */
export function watchs(runs: Runs, at: number): State | null {
  const { now } = runs;
  return now?.owner === 'watch' && !isStale(now.state.player, at) ? now.state : null;
}

/** The iPhone's state for its context: a workout under way, or the last to end until its day is over. */
export function stateToSend(runs: Runs, at: number): State | null {
  const { now } = runs;
  if (now?.owner !== 'phone') return null;
  const { player } = now.state;
  if (player.finishedAt === null) return isStale(player, at) ? null : now.state;
  const day = (moment: number) => localDateOf(new Date(moment));
  return day(player.finishedAt) === day(at) ? now.state : null;
}

/** A finish from the watch: whether it is new, and the runs with it waiting to be shown. */
export function withFinish(
  runs: Runs,
  fact: Body<'finished'>,
  at: number,
): Readonly<{ runs: Runs; fresh: boolean }> {
  const past = pastOf(runs, fact.run);
  if (past !== undefined && (past.turn > fact.turn || past.taken)) return { runs, fresh: false };
  const finish: Finish = { saved: fact.saved, player: fact.player };
  const waiting = isStale(fact.player, at) ? runs.waiting : [...runs.waiting, finish];
  const { now } = runs;
  const ended = now?.owner === 'watch' && now.state.run === fact.run;
  const next: Runs = {
    ...runs,
    now: ended ? { ...now, state: { ...now.state, turn: fact.turn, player: fact.player } } : now,
    waiting: waiting.slice(-FACTS_MOST),
  };
  return {
    runs: withPast(next, fact.run, fact.turn, true),
    fresh: true,
  };
}

/** The next finish to put on screen, once the iPhone has no workout of its own there. */
export function nextShown(runs: Runs, at: number): Readonly<{ runs: Runs; finish: Finish | null }> {
  const [finish, ...waiting] = runs.waiting.filter((each) => !isStale(each.player, at));
  if (finish === undefined) return { runs: { ...runs, waiting: [] }, finish: null };
  const shown = { startedAt: finish.player.startedAt, saved: finish.saved };
  return { runs: { ...runs, waiting, shown }, finish };
}
