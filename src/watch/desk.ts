// What the iPhone's side of the link works from (docs/watch-link.md): its ports, what it keeps, and who
// is here. This is the one place that says whether there is somebody to act for. Nobody is known until
// the app says so, but for the person whose mark is kept: iOS may start the app in the background for
// a message, and what the watch sent is theirs whether or not a screen has been drawn. From the moment
// a leave begins (src/session/generation.ts) nothing is taken and nothing of theirs is sent, until the
// clear has gone (link.ts). Pure over its ports.

import type { By } from '../book/schemas';
import type { KeptStore } from '../lib/kept';
import { liveNow, type Live } from '../session/generation';
import type { CheckInType } from '../today/schemas';
import type { Player, PlayerAction } from '../workouts/player';
import { linkKept, type LinkEntry, type LinkKept } from './kept';
import type { MarkPorts } from './marks';
import type { WatchPort } from './port';

/** The iPhone's own player (src/workouts/use-player.ts). */
export type PlayerPort = Readonly<{
  read: () => Player | null;
  act: (make: (now: number) => PlayerAction) => void;
  /** Puts a player in the iPhone's one place for it; false when it was not kept. */
  put: (player: Player) => boolean;
  /** Puts away the workout that began then, and no other. */
  putAway: (startedAt: number) => void;
  /** What a finish leaves on the phone; `followed` when it is the programme the person follows. */
  keepResults: (player: Player, followed: boolean) => void;
}>;

/** The one place a workout is written as a file before it is handed over. */
export type FilesPort = Readonly<{
  /** Writes `<id>.json` and answers where it is; null when it could not. */
  write: (id: string, text: string) => string | null;
  drop: (id: string) => void;
  dropAll: () => void;
}>;

export type LinkDeps = MarkPorts &
  Readonly<{
    port: WatchPort;
    store: () => KeptStore;
    /** False when this launch's store is memory alone: then nothing is ever said to be kept. */
    persistent: () => boolean;
    now: () => number;
    player: PlayerPort;
    /** A workout begun on the iPhone opens the watch app (src/health/watch-start). It never throws. */
    startWatch: (type: CheckInType, hasWatch: () => Promise<boolean>) => Promise<boolean>;
    /** Whose words the workout of the player's room is (src/together): null until that is known;
     * undefined when no room began it. */
    roomBy: (player: Player) => By | undefined;
    /** Whose words an item of the book is, as the phone holds it. */
    bookBy: (itemId: string) => By;
    files: FilesPort;
    /** Whether anything of the person stays once their session has ended by itself (keep-after-ended.ts). */
    keepAfterEnded: boolean;
    /** An answer from the watch is in the outbox: Today is read again, which sends it. */
    onDry: () => void;
  }>;

/**
 * unknown: nothing is sent, and what the watch has stays. nobody: it is cleared, and `entry` is whose
 * it was when their session ended by itself.
 */
export type Who =
  | Readonly<{ kind: 'unknown' }>
  | Readonly<{ kind: 'nobody'; entry: LinkEntry | null }>
  | Readonly<{ kind: 'person'; entry: LinkEntry }>;

export type Desk = Readonly<{
  deps: LinkDeps;
  kept: LinkKept;
  who: () => Who;
  /** The person's entry while there is somebody to act for; null otherwise. */
  person: () => LinkEntry | null;
  /** Keeps the entry as the person here now; false when it was not kept. */
  here: (entry: LinkEntry) => boolean;
  /** Nobody is here. With an entry, it is kept for when the same person is back. */
  nobody: (entry: LinkEntry | null) => void;
}>;

const UNKNOWN: Who = Object.freeze({ kind: 'unknown' });

function whoKept(entry: LinkEntry | null, keepAfterEnded: boolean): Who {
  if (entry === null) return UNKNOWN;
  if (!entry.ended) return { kind: 'person', entry };
  // one kept before the switch was turned off is nobody's now
  return { kind: 'nobody', entry: keepAfterEnded ? entry : null };
}

export function createDesk(deps: LinkDeps): Desk {
  const kept = linkKept(deps.store);
  let known: Who | null = null;
  let live: Live = liveNow();
  const who = () => {
    known ??= whoKept(kept.link.get(), deps.keepAfterEnded);
    return known;
  };
  return Object.freeze({
    deps,
    kept,
    who,
    person: () => {
      const now = who();
      return now.kind === 'person' && live() ? now.entry : null;
    },
    here: (entry: LinkEntry) => {
      known = { kind: 'person', entry };
      live = liveNow();
      return kept.link.set(entry);
    },
    nobody: (left: LinkEntry | null) => {
      const entry = left === null ? null : { ...left, ended: true };
      known = { kind: 'nobody', entry };
      live = liveNow();
      kept.link.set(entry);
    },
  });
}
