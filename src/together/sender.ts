// Sending the person's progress (docs/api.md): when the state or the move changes and nothing in
// between, at most once a second, only the latest. With no signal it is tried again with whatever
// is latest by then, so the room catches up; a 429 is waited out. An end (done, stopped) is never
// replaced by anything after it. A room that is gone stops it for good. Pure over its ports.

import { isApiError } from '../api/errors';
import { isEnd, sameProgress } from './progress';
import type { Progress } from './schemas';

export const SEND_GAP_MS = 1_000;
export const SEND_AGAIN_MS = 5_000;

export type SenderPorts = Readonly<{
  send: (progress: Progress) => Promise<void>;
  now: () => number;
  /** Runs `run` after `ms`. */
  wait: (ms: number, run: () => void) => void;
  /** The server has it. */
  delivered: (progress: Progress) => void;
  /** The room is gone for this person: nothing more will be taken. */
  gone: () => void;
}>;

export type ProgressSender = Readonly<{ offer: (progress: Progress) => void }>;

const GONE: readonly string[] = ['not_found', 'invalid_request', 'no_group'];

function isGone(error: unknown): boolean {
  return isApiError(error) && error.code !== undefined && GONE.includes(error.code);
}

/** How long to hold back after a failure. */
function holdFor(error: unknown, now: number): number {
  if (!isApiError(error) || error.kind !== 'limit') return SEND_AGAIN_MS;
  return Math.max(SEND_GAP_MS, (error.retryAt ?? now + SEND_GAP_MS) - now);
}

type State = {
  wanted: Progress | null;
  sent: Progress | null;
  nextAt: number;
  busy: boolean;
  waiting: boolean;
  stopped: boolean;
};

function due(state: State): Progress | null {
  if (state.busy || state.waiting || state.stopped) return null;
  return sameProgress(state.wanted, state.sent) ? null : state.wanted;
}

/** Sends what is due, or waits out the gap first; then looks again. */
function pumpOf(state: State, ports: SenderPorts): () => void {
  const failed = (error: unknown) => {
    if (isGone(error)) {
      state.stopped = true;
      ports.gone();
      return;
    }
    state.nextAt = Math.max(state.nextAt, ports.now() + holdFor(error, ports.now()));
  };
  const later = (ms: number) => {
    state.waiting = true;
    ports.wait(ms, () => {
      state.waiting = false;
      pump();
    });
  };
  const pump = (): void => {
    const progress = due(state);
    if (progress === null) return;
    const early = state.nextAt - ports.now();
    if (early > 0) return later(early);
    state.busy = true;
    state.nextAt = ports.now() + SEND_GAP_MS;
    void ports
      .send(progress)
      .then(() => {
        state.sent = progress;
        ports.delivered(progress);
      })
      .catch(failed)
      .finally(() => {
        state.busy = false;
        pump();
      });
  };
  return pump;
}

export function createProgressSender(ports: SenderPorts): ProgressSender {
  // one object held for the sender's life: its fields are its state, never handed out
  const state: State = {
    wanted: null,
    sent: null,
    nextAt: 0,
    busy: false,
    waiting: false,
    stopped: false,
  };
  const pump = pumpOf(state, ports);
  return Object.freeze({
    offer: (progress: Progress) => {
      if (state.wanted !== null && isEnd(state.wanted)) return;
      state.wanted = progress;
      pump();
    },
  });
}
