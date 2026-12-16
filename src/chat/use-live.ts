// The chat's live stream wired to the chat (US-307): one stream while `on` (the chat on screen, the
// app in front), none otherwise, run by the state in live-machine.ts. While it is up the chat reads
// the timeline once a minute and at once on `changed` (use-chat.ts); while it is not, every 5
// seconds, as before. A stream the server ends, or that is cut off, opens again after a wait with a
// random part; one refused for a reason waiting cannot fix (no group, deleting everything) waits
// for the chat to come back on screen. Leaving the screen, the app going to the back, the person
// leaving the group (the chat unmounts) or the session ending (src/session/generation.ts) closes
// it. Who is answering is kept here, and cleared whenever the stream is not up (a new stream says
// it again when it opens). Nothing is logged but an error's class. The stream is the group on
// screen's, named with `?group=` like every call about one group (PRD-003 US-301).

import { useCallback, useEffect, useReducer, useRef, useState } from 'react';

import { useGroupClient } from '../group/use-on-screen';
import { logger } from '../lib/logger';
import { liveNow } from '../session/generation';
import { nextExpiry, NOBODY_ANSWERING, withAnswering, type Answering } from './answering';
import { liveRetryable, readLive } from './live-api';
import type { LiveEvent } from './live-events';
import {
  isLiveUp,
  isStreaming,
  LIVE_CLOSED,
  liveWaitMs,
  nextLive,
  wasSteady,
  type LiveState,
} from './live-machine';

export type LiveChat = Readonly<{
  /** The stream is up: the chat reads once a minute, and on `changed`. */
  up: boolean;
  answering: Answering;
  /** The phone's clock when `answering` was last looked at: an expiry moves it on. */
  now: number;
}>;

/** Runs one stream while the state is opening or open; a new `opens` is a new stream. */
function useStream(
  streaming: boolean,
  opens: number,
  dispatch: (input: Parameters<typeof nextLive>[1]) => void,
  onEvent: (event: LiveEvent) => void,
) {
  // the group on screen's stream: every call under /v1/groups/current names the group (PRD-003)
  const { client } = useGroupClient();
  const latest = useRef(onEvent);
  latest.current = onEvent;
  useEffect(() => {
    if (!streaming) return undefined;
    const controller = new AbortController();
    const live = liveNow();
    const current = () => live() && !controller.signal.aborted;
    const opened: { at: number | null } = { at: null };
    const steady = () => wasSteady(opened.at, Date.now());
    readLive(client, {
      signal: controller.signal,
      onOpen: () => {
        if (!current()) return;
        opened.at = Date.now();
        dispatch({ type: 'opened' });
      },
      onEvent: (event) => current() && latest.current(event),
    })
      .then(() => current() && dispatch({ type: 'ended', steady: steady() }))
      .catch((error: unknown) => {
        if (!current()) return;
        logger.warn(
          '[chat] the live stream failed',
          error instanceof Error ? error.name : 'unknown',
        );
        dispatch({ type: 'failed', retry: liveRetryable(error), steady: steady() });
      });
    return () => controller.abort();
    // `opens` makes each stream its own: opening → open keeps the one stream
  }, [streaming, opens, client, dispatch]);
}

/** The wait before opening again, with a random part drawn for each wait. */
function useWait(state: LiveState, dispatch: (input: { type: 'waited' }) => void) {
  const waiting = state.status === 'waiting';
  const { failures, opens } = state;
  useEffect(() => {
    if (!waiting) return undefined;
    const wait = liveWaitMs({ status: 'waiting', failures, opens }, Math.random());
    const timer = setTimeout(() => dispatch({ type: 'waited' }), wait);
    return () => clearTimeout(timer);
  }, [waiting, failures, opens, dispatch]);
}

/** Who is answering, cleared while the stream is not up, and looked at again when one expires. */
function useAnswering(up: boolean) {
  const [answering, setAnswering] = useState<Answering>(NOBODY_ANSWERING);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!up) setAnswering(NOBODY_ANSWERING);
  }, [up]);
  useEffect(() => {
    const at = nextExpiry(answering, Date.now());
    if (at === null) return undefined;
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, at - Date.now()));
    return () => clearTimeout(timer);
  }, [answering, now]);
  const apply = useCallback((event: LiveEvent) => {
    const at = Date.now();
    setNow(at);
    setAnswering((state) => withAnswering(state, event, at));
  }, []);
  return { answering, now, apply };
}

export function useLive(on: boolean, onChanged: () => void): LiveChat {
  const [state, dispatch] = useReducer(nextLive, LIVE_CLOSED);
  useEffect(() => dispatch({ type: on ? 'show' : 'hide' }), [on]);
  const up = isLiveUp(state);
  const answering = useAnswering(up);
  const changed = useRef(onChanged);
  changed.current = onChanged;
  const { apply } = answering;
  const onEvent = useCallback(
    (event: LiveEvent) => {
      if (event.kind === 'changed') changed.current();
      else apply(event);
    },
    [apply],
  );
  useStream(isStreaming(state), state.opens, dispatch, onEvent);
  useWait(state, dispatch);
  return { up, answering: answering.answering, now: answering.now };
}
