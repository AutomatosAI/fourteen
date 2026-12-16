// The chat's live stream, as a state (US-307; docs/api.md, GET /v1/groups/current/chat/live). Pure:
// use-live.ts opens the stream when the state says `opening` and waits when it says `waiting`.
//
//   closed   the chat is off the screen, the app is at the back, or the person left: no stream
//   opening  the chat is on screen and a stream is being opened
//   open     the stream is up: the chat reads the timeline once a minute, and at once on `changed`
//   waiting  the stream ended or was cut off: it opens again after a wait with a random part
//   refused  the server refused it in a way waiting cannot fix (no group, no consent, deleting,
//            signed out): no stream until the chat comes back on screen
//
// While it is not `open` the chat reads the timeline every 5 seconds, exactly as without it. The
// wait doubles after each failure in a row (FIRST_WAIT_MS, to MOST_WAIT_MS), and each is spread
// between half and one and a half times itself, so phones cut off together (a server restart)
// come back over a few seconds, not at once. Only a stream that stayed up a while (STEADY_MS) clears
// the count: one the server ended at its 15 minutes waits the first wait, while a third phone, whose
// new stream closes another's (two a person at most), is answered by longer and longer waits and
// never by phones closing each other's streams every two seconds.

export type LiveStatus = 'closed' | 'opening' | 'open' | 'waiting' | 'refused';

/** `opens` counts the streams opened, so each one is its own (use-live.ts keys on it). */
export type LiveState = Readonly<{ status: LiveStatus; failures: number; opens: number }>;

export type LiveInput =
  | Readonly<{ type: 'show' }>
  | Readonly<{ type: 'hide' }>
  | Readonly<{ type: 'opened' }>
  /** The server ended the stream (its time was up, or it was closed for a new one). */
  | Readonly<{ type: 'ended'; steady: boolean }>
  /** The stream failed: `retry` false for a refusal waiting cannot fix. */
  | Readonly<{ type: 'failed'; retry: boolean; steady: boolean }>
  | Readonly<{ type: 'waited' }>;

export const LIVE_CLOSED: LiveState = Object.freeze({ status: 'closed', failures: 0, opens: 0 });

export const FIRST_WAIT_MS = 2_000;
export const MOST_WAIT_MS = 30_000;
/** A stream that was up this long was a good one: its end starts the waits from the first again. */
export const STEADY_MS = 60_000;

/** Whether a stream that opened at `openedAt` (null: it never did) had stayed up a while by `now`. */
export function wasSteady(openedAt: number | null, now: number): boolean {
  return openedAt !== null && now - openedAt >= STEADY_MS;
}

/** A stream is being opened or is open: use-live.ts holds one while this is true. */
export function isStreaming(state: LiveState): boolean {
  return state.status === 'opening' || state.status === 'open';
}

/** The stream ended or failed: wait (more each failure in a row), or stop for good. */
function afterStream(
  state: LiveState,
  input: Extract<LiveInput, { type: 'ended' | 'failed' }>,
): LiveState {
  if (!isStreaming(state)) return state;
  if (input.type === 'failed' && !input.retry) return { ...state, status: 'refused' };
  const before = input.steady ? 0 : state.failures;
  const counts = input.type === 'failed' || !input.steady;
  return { ...state, status: 'waiting', failures: counts ? before + 1 : before };
}

/** The state opens a new stream: from closed when shown, from waiting when the wait is over. */
function opening(state: LiveState, from: LiveStatus): LiveState {
  if (state.status !== from) return state;
  return {
    status: 'opening',
    failures: from === 'closed' ? 0 : state.failures,
    opens: state.opens + 1,
  };
}

export function nextLive(state: LiveState, input: LiveInput): LiveState {
  switch (input.type) {
    case 'show':
      return opening(state, 'closed');
    case 'hide':
      return { ...LIVE_CLOSED, opens: state.opens };
    case 'opened':
      return state.status === 'opening' ? { ...state, status: 'open' } : state;
    case 'waited':
      return opening(state, 'waiting');
    default:
      return afterStream(state, input);
  }
}

/** How long `waiting` waits: `random` is in [0, 1). */
export function liveWaitMs(state: LiveState, random: number): number {
  const base = Math.min(MOST_WAIT_MS, FIRST_WAIT_MS * 2 ** Math.max(0, state.failures - 1));
  return Math.round(base * (0.5 + random));
}

/** True while the stream is up: the timeline is read once a minute, and on `changed`. */
export function isLiveUp(state: LiveState): boolean {
  return state.status === 'open';
}
