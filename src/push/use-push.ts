// Push wired to the signed-in shell. usePushRegistration (mounted once, in the signed-in gate,
// src/app-state/AppGate.tsx) sends the phone's token with the session's client when the shell
// mounts, each time the app comes back to the front (the person may have allowed notifications in
// the phone's settings, or through the app's one ask) and when the phone says its token changed.
// usePushArrivals (mounted beside it) hands each push that arrives while the app is open to the
// group chat on screen, which reads again at once when it is about its group (on-screen.ts).
// usePushTaps hands each tap's destination (tap.ts) to the screen that opens the group chat
// (PushTaps.tsx, in the tabs layout): the tap that opened the app once, then every tap while it
// runs.

import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { useApiClient } from '../app-state/session';
import { showWhileOpen } from '../reminders/native';
import { appPushRegistration, lastTap, onArrive, onTap, onTokenChange, type Tap } from './native';
import { pushArrived } from './on-screen';
import { onceEach, tapTarget, type TapTarget } from './tap';

/** The taps already handled in this run of the app, whichever mount of the tabs handled them. */
const firstTime = onceEach();

export function usePushRegistration(): void {
  const client = useApiClient();
  useEffect(() => {
    showWhileOpen();
    const register = () => void appPushRegistration.register(client);
    register();
    const front = AppState.addEventListener('change', (state) => state === 'active' && register());
    const stopTokens = onTokenChange(register);
    return () => {
      front.remove();
      stopTokens();
    };
  }, [client]);
}

/** A push that arrives while the app is open makes the chat on screen read again, when it is its. */
export function usePushArrivals(): void {
  useEffect(() => onArrive((data) => void pushArrived(data)), []);
}

/**
 * Calls `open` with where each tap goes, for the person's current group: its id, null when they
 * are in none, undefined while it is not known yet (taps wait until it is, so the tap that opened
 * the app is not lost to a group still loading). A tap that goes nowhere is not handed on. Each tap
 * is handled once in a run of the app, the launch tap included, however often the tabs mount.
 */
export function usePushTaps(
  currentGroupId: string | null | undefined,
  open: (target: Exclude<TapTarget, { kind: 'nowhere' }>) => void,
): void {
  const latest = useRef({ currentGroupId, open });
  latest.current = { currentGroupId, open };
  const known = currentGroupId !== undefined;
  useEffect(() => {
    if (!known) return undefined;
    const handle = (tap: Tap) => {
      if (!firstTime(tap.id)) return;
      const target = tapTarget(tap.data, latest.current.currentGroupId ?? null);
      if (target.kind !== 'nowhere') latest.current.open(target);
    };
    const first = lastTap();
    if (first !== null) handle(first);
    return onTap(handle);
  }, [known]);
}
