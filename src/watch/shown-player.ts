// The workout the iPhone's screens show: its own, or the one the person's watch has (seen.ts). The
// player reads it and acts on it through here (src/workouts/PlayerScreen.tsx), "Carry on" shows it, and
// a room is told how far it is (src/together/use-room-progress.ts). A step of the watch's that runs out
// on its own is moved on here by a timer, so the iPhone shows the next one with no word from the watch.

import { useEffect, useReducer, useSyncExternalStore } from 'react';

import { memoryStore } from '../lib/memory-store';
import { appStorage } from '../storage/mmkv';
import { readPlayer } from '../workouts/kept';
import { clockEnds, type Player, type PlayerAction } from '../workouts/player';
import { PLAYER_COPY } from '../workouts/strings';
import { actOnWorkout, usePlayer } from '../workouts/use-player';
import { appWatchLink } from './app-link';
import { actOn, seenAt } from './seen';
import { WATCH_COPY } from './strings';
import { useWatch } from './use-watch-link';

/** Past the end of a step by this much, so the clock is over when it is looked at. */
const AFTER_MS = 30;

/** The words of the last action the watch did not do, until they are shown. */
const refused = memoryStore<Readonly<{ words: string | null }>>({ words: null });

/** The watch's workout as it is now, a finished one too until the watch has none; null for none. */
export function useOnWatch(): Player | null {
  const player = useWatch().latest?.player ?? null;
  const [, redraw] = useReducer((times: number) => times + 1, 0);
  const seen = player === null ? null : seenAt(player, Date.now());
  const ends = seen === null || seen.pausedAt !== null ? null : clockEnds(seen);
  useEffect(() => {
    if (ends === null) return undefined;
    const timer = setTimeout(redraw, Math.max(0, ends - Date.now()) + AFTER_MS);
    return () => clearTimeout(timer);
  }, [ends]);
  return seen;
}

/** The iPhone's own workout, else the one the watch has under way; null when neither has one. */
export function useShownPlayer(): Player | null {
  const own = usePlayer();
  const onWatch = useOnWatch();
  return own ?? (onWatch?.finishedAt === null ? onWatch : null);
}

/** Whether what is on screen is the watch's. */
export function useIsWatchs(): boolean {
  const own = usePlayer();
  return useWatch().workout !== null && own === null;
}

/** What the player says with no workout to show: the watch's has just ended, or there is none. */
export function useNoPlayerWords(): string {
  return useWatch().latest === null ? PLAYER_COPY.none : WATCH_COPY.finished;
}

/** One action on the workout on screen, as actOnWorkout: done here, or asked of the watch. */
export function actOnShown(make: (now: number) => PlayerAction): void {
  const link = appWatchLink();
  void actOn(
    {
      own: () => readPlayer(appStorage(), Date.now()),
      act: actOnWorkout,
      onWatch: () => link.view.get().workout !== null,
      ask: link.ask,
      now: Date.now,
      say: (words) => refused.update(() => ({ words })),
    },
    make,
  );
}

/** The words to show once, after an action the watch did not do. */
export function useRefusedWords(show: (words: string) => void): void {
  const { words } = useSyncExternalStore(refused.subscribe, refused.get, refused.get);
  useEffect(() => {
    if (words === null) return;
    refused.update(() => ({ words: null }));
    show(words);
  }, [words, show]);
}
