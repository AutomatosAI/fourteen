// Push wired to the signed-in shell. usePushRegistration (mounted once, in the signed-in gate,
// src/app-state/AppGate.tsx) sends the phone's token with the session's client when the shell
// mounts, each time the app comes back to the front (the person may have allowed notifications in
// the phone's settings, or through the app's one ask) and when the phone says its token changed.
// usePushTaps hands each tap's destination (tap.ts) to the screen that opens the group chat: the
// tap that opened the app once, then every tap while it runs.

import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { useApiClient } from '../app-state/session';
import { showWhileOpen } from '../reminders/native';
import { appPushRegistration, lastTap, onTap, onTokenChange, type Tap } from './native';
import { tapTarget, type TapTarget } from './tap';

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

/**
 * Calls `open` with where each tap goes, for the person's current group: its id, null when they
 * are in none, undefined while it is not known yet (taps wait until it is, so the tap that opened
 * the app is not lost to a group still loading). A tap that goes nowhere is not handed on. Each tap
 * is handled once, the launch tap included.
 */
export function usePushTaps(
  currentGroupId: string | null | undefined,
  open: (target: Exclude<TapTarget, { kind: 'nowhere' }>) => void,
): void {
  const handled = useRef<ReadonlySet<string>>(new Set());
  const latest = useRef({ currentGroupId, open });
  latest.current = { currentGroupId, open };
  const known = currentGroupId !== undefined;
  useEffect(() => {
    if (!known) return undefined;
    const handle = (tap: Tap) => {
      if (handled.current.has(tap.id)) return;
      handled.current = new Set([...handled.current, tap.id]);
      const target = tapTarget(tap.data, latest.current.currentGroupId ?? null);
      if (target.kind !== 'nowhere') latest.current.open(target);
    };
    const first = lastTap();
    if (first !== null) handle(first);
    return onTap(handle);
  }, [known]);
}
