// Delete all my data (US-119) as a state machine with a pure reducer. Nothing on the phone is
// cleared before the server's 204, or a 401 (the ordinary ended session: the account is gone and
// the server finishes the rest itself). Until then the person is in "Deleting your data":
// - idle: nothing begun on this phone (Settings' screen says what goes and asks to confirm);
// - deleting: DELETE /v1/me is on its way;
// - failed: it did not finish (502, 503, no network, anything but a 204 or a 401): "Try again"
//   sends the same call, which carries on from where it stopped;
// - waiting: any route answered 409 erase_in_progress (another phone began it), at any time:
//   the same screen, and "Try again" sends DELETE /v1/me;
// - clearing: the 204 (deleted) or a 401 (ended): the phone clears itself through the one leave
//   path, as an ended session does, and shows the first screen.
// Pure: erase-store.ts holds it per session and EraseGate.tsx draws it.

import { isApiError } from '../api/errors';

export type EraseFailure = 'network' | 'busy' | 'server';

export type EraseState =
  | Readonly<{ kind: 'idle' }>
  | Readonly<{ kind: 'deleting' }>
  | Readonly<{ kind: 'failed'; failure: EraseFailure }>
  | Readonly<{ kind: 'waiting' }>
  | Readonly<{ kind: 'clearing'; why: 'deleted' | 'ended' }>;

/** What DELETE /v1/me answered: 204, or the error it threw. */
export type EraseAnswer = Readonly<{ ok: true }> | Readonly<{ ok: false; error: unknown }>;

export type EraseEvent =
  /** The person confirmed on Settings' screen. */
  | Readonly<{ type: 'confirm' }>
  /** "Try again" on the Deleting screen. */
  | Readonly<{ type: 'retry' }>
  /** DELETE /v1/me answered. */
  | Readonly<{ type: 'answered'; answer: EraseAnswer }>
  /** Some route answered 409 erase_in_progress. */
  | Readonly<{ type: 'erasingSeen' }>;

export const ERASE_IDLE: EraseState = Object.freeze({ kind: 'idle' });
const DELETING: EraseState = Object.freeze({ kind: 'deleting' });
const WAITING: EraseState = Object.freeze({ kind: 'waiting' });

const UNAUTHORIZED = 401;
const BUSY = 503;

/** What a failed DELETE /v1/me was, for its words. */
export function failureOf(error: unknown): EraseFailure {
  if (!isApiError(error)) return 'network';
  if (error.kind === 'network') return 'network';
  return error.status === BUSY || error.kind === 'limit' ? 'busy' : 'server';
}

/** The state an answer to DELETE /v1/me leads to. */
export function afterAnswer(answer: EraseAnswer): EraseState {
  if (answer.ok) return { kind: 'clearing', why: 'deleted' };
  if (isApiError(answer.error) && answer.error.status === UNAUTHORIZED) {
    return { kind: 'clearing', why: 'ended' };
  }
  return { kind: 'failed', failure: failureOf(answer.error) };
}

export function erase(state: EraseState, event: EraseEvent): EraseState {
  switch (event.type) {
    case 'confirm':
      return state.kind === 'idle' ? DELETING : state;
    case 'retry':
      return state.kind === 'failed' || state.kind === 'waiting' ? DELETING : state;
    case 'answered':
      return state.kind === 'deleting' ? afterAnswer(event.answer) : state;
    case 'erasingSeen':
      return state.kind === 'idle' ? WAITING : state;
  }
}

/** Whether the app shows "Deleting your data" in place of everything else. */
export function showsDeleting(state: EraseState): boolean {
  return state.kind !== 'idle';
}

/** Whether the call is on its way (the screen offers no "Try again" meanwhile). */
export function isSending(state: EraseState): boolean {
  return state.kind === 'deleting' || state.kind === 'clearing';
}
