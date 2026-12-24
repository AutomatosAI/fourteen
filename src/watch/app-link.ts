// The app's one link to the watch (link.ts), wired to the phone: the library's wire (native.ts, or
// Android's, which does nothing), the encrypted store, the iPhone's own player (src/workouts), the
// files, and expo-crypto for the ids, the marks and the print. Made on first use and opened by
// register.ts. Tests never import this file (it opens the native store): they test link.ts over fakes.

import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from 'expo-crypto';

import { queryKeys } from '../api/query-keys';
import { appQueryClient } from '../app-state/query-root';
import { startOnWatch } from '../health/watch-start';
import { noteStarted } from '../programmes/steps/use-steps';
import { appStorage, isStoragePersistent } from '../storage/mmkv';
import { readLink } from '../together/use-link';
import { keepResults } from '../workouts/keep-results';
import { readPlayer, writePlayer } from '../workouts/kept';
import type { Player } from '../workouts/player';
import { actOnWorkout, putAwayWorkout } from '../workouts/use-player';
import { heldBookBy, heldRoomBy } from '../workouts/voice/held-writer';
import type { PlayerPort } from './desk';
import { watchFiles } from './files';
import { KEEP_AFTER_ENDED } from './keep-after-ended';
import { createWatchLink, type WatchLink } from './link';
import { watchWire } from './native';
import { whenLeaving } from './on-leave';
import { createPort } from './port';

const phonePlayer: PlayerPort = Object.freeze({
  read: () => readPlayer(appStorage(), Date.now()),
  act: actOnWorkout,
  put: (player: Player) => {
    if (!writePlayer(appStorage(), player)) return false;
    // a tick changes only what the clock has, and tells every screen that reads the player
    actOnWorkout((now) => ({ type: 'tick', now }));
    return true;
  },
  putAway: putAwayWorkout,
  keepResults: (player: Player, followed: boolean) => {
    // as Start does for one begun on the iPhone, before what its end came to is kept
    if (followed && player.programme !== null) noteStarted(player.programme.id);
    keepResults(player);
  },
});

let link: WatchLink | null = null;
let isDeleting: () => boolean = () => false;

export function appWatchLink(): WatchLink {
  if (link !== null) return link;
  const made = createWatchLink({
    port: createPort(watchWire()),
    store: appStorage,
    persistent: isStoragePersistent,
    now: Date.now,
    uuid: randomUUID,
    digest: (text: string) => digestStringAsync(CryptoDigestAlgorithm.SHA256, text),
    player: phonePlayer,
    startWatch: startOnWatch,
    roomBy: (player: Player) => heldRoomBy(appQueryClient, readLink(), player),
    bookBy: (itemId: string) => heldBookBy(appQueryClient, itemId),
    files: watchFiles,
    keepAfterEnded: KEEP_AFTER_ENDED,
    onDry: () => void appQueryClient.invalidateQueries({ queryKey: queryKeys.today() }),
  });
  whenLeaving({ leave: made.leave, deleting: () => isDeleting() });
  link = made;
  return made;
}

/** How to tell that the leave under way ends a Delete all (use-watch-link.ts). */
export function whenDeleting(deleting: () => boolean): void {
  isDeleting = deleting;
}
