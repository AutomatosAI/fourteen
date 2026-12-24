// What the iPhone's screens may know of the watch and of the workout under way (link.ts makes it, each
// time what is kept of the workout changes; useWatch reads it). Pure.

import type { By } from '../book/schemas';
import type { Player } from '../workouts/player';
import type { Runs } from './kept';
import { watchs } from './runs';

export type OnWatch = Readonly<{ run: string; player: Player }>;

export type WatchView = Readonly<{
  /** A watch is paired and has Fourteen on it. */
  ready: boolean;
  /** It can be asked something now. */
  near: boolean;
  /** The workout the watch has under way, to show here; null when it has none. */
  workout: OnWatch | null;
  /** The same, and once it is finished too until the watch says it is gone: how far its room is told. */
  latest: OnWatch | null;
  /** Whose words the workout under way is, by when it began, whichever device has it; null for none. */
  wrote: Readonly<{ startedAt: number; by: By }> | null;
  /** The iPhone had a workout under way and the watch's took its place. */
  gaveWay: boolean;
}>;

/** With no workout anywhere. */
export const NOTHING_GOING = Object.freeze({
  workout: null,
  latest: null,
  wrote: null,
  gaveWay: false,
});
export const NOTHING: WatchView = Object.freeze({ ready: false, near: false, ...NOTHING_GOING });

/** The workout under way as the screens are to have it. */
export function seenIn(runs: Runs, at: number): Pick<WatchView, 'workout' | 'latest' | 'wrote'> {
  const state = watchs(runs, at);
  const latest = state === null ? null : { run: state.run, player: state.player };
  const going = runs.now?.state;
  return {
    latest,
    workout: latest?.player.finishedAt === null ? latest : null,
    wrote: going === undefined ? null : { startedAt: going.player.startedAt, by: going.writer },
  };
}
