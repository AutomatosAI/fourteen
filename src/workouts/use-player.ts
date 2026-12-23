// The workout under way wired to the phone's store (kept.ts): every screen reads the same entry
// (the player, Today's and Workouts's "Carry on"), and each action writes the next state at once,
// so a closed app comes back where it was. The clock is read from kept times (player.ts): the
// screen asks for a tick a few times a second only to redraw the count. Nothing here talks to the
// server; the finish's check-in is the one call (finish.ts, FinishView.tsx). When a workout ends,
// what its moves and its programme's session came to is kept on the phone, once (keep-results.ts).

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import { appStorage } from '../storage/mmkv';
import { noteStarted } from '../programmes/steps/use-steps';
import { keepResults } from './keep-results';
import { clearPlayer, PLAYER_STORAGE_KEY, readPlayer, writePlayer } from './kept';
import {
  playerReducer,
  startPlayer,
  type Player,
  type PlayerAction,
  type StartInput,
} from './player';

const listeners = new Set<() => void>();
let seen: Readonly<{ text: string | null; value: Player | null }> | null = null;

function storedText(): string | null {
  try {
    return appStorage().getItem(PLAYER_STORAGE_KEY);
  } catch {
    return null;
  }
}

function snapshot(): Player | null {
  const text = storedText();
  if (seen === null || seen.text !== text) {
    seen = { text, value: readPlayer(appStorage(), Date.now()) };
  }
  return seen.value;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function tell() {
  listeners.forEach((listener) => listener());
}

/** Starts a workout, putting away any other under way; `now` is when it began. */
export function startWorkout(input: Omit<StartInput, 'now'>, now: number = Date.now()): void {
  writePlayer(appStorage(), startPlayer({ ...input, now }));
  if (input.programme !== undefined) noteStarted(input.programme.id);
  tell();
}

/** One action on the workout under way; nothing when none is. */
export function actOnWorkout(make: (now: number) => PlayerAction): void {
  const kept = readPlayer(appStorage(), Date.now());
  if (kept === null) return;
  const next = playerReducer(kept, make(Date.now()));
  if (next !== kept) writePlayer(appStorage(), next);
  if (kept.finishedAt === null && next.finishedAt !== null) keepResults(next);
  tell();
}

/** The finish is dealt with, or the person put the workout away. With `startedAt`, only the workout
 * that began then: another may have been started while its check-in was on its way. */
export function putAwayWorkout(startedAt?: number): void {
  if (startedAt !== undefined && readPlayer(appStorage(), Date.now())?.startedAt !== startedAt)
    return;
  clearPlayer(appStorage());
  tell();
}

/** The workout under way, as kept; null when none is. */
export function usePlayer(): Player | null {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/** The phone's clock, read again every `everyMs` while `running`. */
export function useClock(running: boolean, everyMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  const tick = useCallback(() => setNow(Date.now()), []);
  useEffect(() => {
    tick();
    if (!running) return undefined;
    const timer = setInterval(tick, everyMs);
    return () => clearInterval(timer);
  }, [running, everyMs, tick]);
  return now;
}
