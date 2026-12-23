// What a side does with a message it could read (docs/watch-link.md): whether it is for the person
// signed in now, whether a fact was seen before, whether an Ask came too late to act on, and which of
// two states of a workout stands. The watch has the same rules (MessagesRules.swift), over the same
// examples (contract/). Pure: every moment is handed in.

import type { Dropped, Message, MessageOf } from './messages';

/** An Ask older than this is not acted on: a press nobody is waiting for any more is not sent. */
export const ASK_LATE_MS = 10_000;
/** After this with no answer the one who asked says it does not know, and asks nothing again. */
export const ASK_WAIT_MS = 20_000;
/** The facts the watch keeps until they are handled; past it the oldest goes. */
export const FACTS_MOST = 40;
/** With no word from the iPhone for this many days, the watch hides and removes the figures. */
export const QUIET_DAYS_MOST = 14;

/** The person a side is showing (null: nobody), and the facts it has handled. */
export type Holding = Readonly<{ mark: string | null; seen: readonly string[] }>;

/**
 * take: act on it. new_mark: someone else is signed in, so everything of the old mark goes first and
 * then it is taken. other_mark: not for the person here, so nothing is done with it. seen: a fact
 * handled before, so nothing changes, and it is still named as handled.
 */
export type Admission = 'take' | 'new_mark' | 'other_mark' | 'seen';

export function admit(message: Message, holding: Holding): Admission {
  const same = message.mark === holding.mark;
  switch (message.kind) {
    case 'note':
    case 'clear':
      return same ? 'take' : 'new_mark';
    case 'answer':
      return 'take';
    case 'dry':
    case 'finished':
      if (!same) return 'other_mark';
      return holding.seen.includes(message.id) ? 'seen' : 'take';
    default:
      return same ? 'take' : 'other_mark';
  }
}

/**
 * A note the watch could not read (a newer app's) still says who is signed in: when that is not the
 * person here, everything of theirs goes, as for a note it could read. Nothing else dropped does this.
 */
export function saysSomeoneElse(dropped: Dropped, holding: Holding): boolean {
  return dropped.kind === 'note' && dropped.mark !== null && dropped.mark !== holding.mark;
}

/** True for an Ask that waited too long on the way. */
export function isLate(ask: Pick<Message, 'at'>, now: number): boolean {
  return now - ask.at > ASK_LATE_MS;
}

/** What two states of a workout are told apart by. */
export type Claim = Readonly<{
  run: string;
  turn: number;
  rev: number;
  startedAt: number;
  /** It is finished. */
  over: boolean;
}>;

export function claimOf(state: MessageOf<'state'>['body']): Claim {
  const { run, turn, rev, player } = state;
  return { run, turn, rev, startedAt: player.startedAt, over: player.finishedAt !== null };
}

const GOING = 1;
const OVER = 0;

/**
 * Which stands. Of one workout: the higher turn, then the higher rev. Of two workouts, each started
 * while the devices were apart: one still going over one that is finished, whichever began later. With
 * both going, or both finished, the one started later (the greater run when both began at one moment,
 * so the two devices agree).
 */
export function standing(held: Claim, got: Claim): 'held' | 'got' | 'same' {
  const [mine, theirs] =
    held.run === got.run
      ? [
          [held.turn, held.rev],
          [got.turn, got.rev],
        ]
      : [
          [held.over ? OVER : GOING, held.startedAt, held.run],
          [got.over ? OVER : GOING, got.startedAt, got.run],
        ];
  const at = mine.findIndex((each, place) => each !== theirs[place]);
  const left = mine[at];
  const right = theirs[at];
  if (left === undefined || right === undefined) return 'same';
  return left > right ? 'held' : 'got';
}

/**
 * The same for a state from the device whose workout is the one held here: its own two workouts have
 * not met, and it began the later one in place of the other, going or finished.
 */
export function newestOf(held: Claim, got: Claim): 'held' | 'got' | 'same' {
  return standing({ ...held, over: false }, { ...got, over: false });
}
