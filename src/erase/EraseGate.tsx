// Delete all, in the signed-in gate (src/app-state/AppGate.tsx): while the session's delete-all
// state (erase-store.ts) is anything but idle, the app shows "Deleting your data" in place of
// every screen. Once the server has answered 204 (or 401: the account is gone, an ended session),
// the phone clears itself through the one leave path, exactly as an ended session does (the
// provider's sign-out may fail, and the path clears whatever it answers), then shows the first
// screen. The push token is only forgotten: the server already dropped it.

import { useEffect, useSyncExternalStore, type ReactNode } from 'react';

import { useApiClient } from '../app-state/session';
import { useAuthSession } from '../auth/AuthRoot';
import { logger } from '../lib/logger';
import { appPushRegistration } from '../push/native';
import { useLeave } from '../session/use-leave';
import { DeletingScreen } from './DeletingScreen';
import { appEraseStore } from './erase-store';
import { showsDeleting, type EraseState } from './machine';

/** The session's delete-all state, as every screen shares it. */
export function useEraseState(sessionId: string): EraseState {
  const get = () => appEraseStore.get(sessionId);
  return useSyncExternalStore(appEraseStore.subscribe, get, get);
}

function useClearWhenDone(sessionId: string, state: EraseState): void {
  const { endHere } = useAuthSession();
  const { endSession } = useLeave();
  const clearing = state.kind === 'clearing';
  useEffect(() => {
    if (!clearing) return;
    appPushRegistration.forget();
    const cleared = endSession().catch((error: unknown) => {
      logger.warn('[erase] clearing the phone after delete-all failed', error);
    });
    // the first screen, once the clearing has run, whether or not every step of it succeeded
    void cleared.then(() => endHere(sessionId));
  }, [clearing, endSession, endHere, sessionId]);
}

export type EraseGateProps = Readonly<{ sessionId: string; children: ReactNode }>;

export function EraseGate({ sessionId, children }: EraseGateProps) {
  const client = useApiClient();
  const state = useEraseState(sessionId);
  useClearWhenDone(sessionId, state);
  if (!showsDeleting(state)) return <>{children}</>;
  return (
    <DeletingScreen state={state} onTryAgain={() => void appEraseStore.send(sessionId, client)} />
  );
}
