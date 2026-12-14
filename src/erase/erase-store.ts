// Delete all's state (machine.ts) for the session it began in, shared by Settings' screen, the
// signed-in gate (EraseGate.tsx) and the one client (watch-client.ts), and the one way the call is
// sent: send() moves the machine (confirm, or retry), sends DELETE /v1/me once at a time, and moves
// it again with the answer. A state is the session's: another session (signed in again) starts at
// idle. No React and no native module: tested over a fake call.

import type { ApiClient } from '../api/client';
import { deleteAll } from './api';
import { erase, ERASE_IDLE, type EraseEvent, type EraseState } from './machine';

type Held = Readonly<{ sessionId: string; state: EraseState }>;

export type EraseStore = Readonly<{
  /** The state for this session (idle for any session it is not held for). */
  get: (sessionId: string) => EraseState;
  dispatch: (sessionId: string, event: EraseEvent) => void;
  subscribe: (listener: () => void) => () => void;
  /** Confirm or Try again: DELETE /v1/me, unless it is already on its way. */
  send: (sessionId: string, client: ApiClient) => Promise<void>;
}>;

export type DeleteCall = (client: ApiClient) => Promise<void>;

export function createEraseStore(call: DeleteCall = deleteAll): EraseStore {
  let held: Held | null = null;
  const listeners = new Set<() => void>();
  const get = (sessionId: string) =>
    held !== null && held.sessionId === sessionId ? held.state : ERASE_IDLE;
  const dispatch = (sessionId: string, event: EraseEvent) => {
    const before = get(sessionId);
    const after = erase(before, event);
    if (after === before) return;
    held = Object.freeze({ sessionId, state: after });
    listeners.forEach((listener) => listener());
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  const send = async (sessionId: string, client: ApiClient) => {
    const before = get(sessionId);
    dispatch(sessionId, before.kind === 'idle' ? { type: 'confirm' } : { type: 'retry' });
    if (before.kind === 'deleting' || get(sessionId).kind !== 'deleting') return;
    try {
      await call(client);
      dispatch(sessionId, { type: 'answered', answer: { ok: true } });
    } catch (error) {
      dispatch(sessionId, { type: 'answered', answer: { ok: false, error } });
    }
  };
  return Object.freeze({ get, dispatch, subscribe, send });
}

/** The app's one store. */
export const appEraseStore = createEraseStore();
