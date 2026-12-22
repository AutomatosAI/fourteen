// The room's stream wired up: one stream while `id` is a room on screen, none otherwise, run by the
// chat's state (src/chat/live-machine.ts): it opens again after a wait, and stops on a refusal
// waiting cannot fix. True while it is up.

import { useEffect, useReducer, useRef } from 'react';

import type { ApiClient } from '../api/client';
import { liveRetryable } from '../chat/live-api';
import {
  isLiveUp,
  isStreaming,
  LIVE_CLOSED,
  liveWaitMs,
  nextLive,
  wasSteady,
  type LiveInput,
} from '../chat/live-machine';
import { logger } from '../lib/logger';
import { liveNow } from '../session/generation';
import { readRoomLive, readThrottle } from './live';

type Stream = Readonly<{
  id: string;
  client: Pick<ApiClient, 'stream'>;
  signal: AbortSignal;
  dispatch: (input: LiveInput) => void;
  onChanged: () => void;
}>;

/** Opens one stream and tells the state how it went. */
function runStream({ id, client, signal, dispatch, onChanged }: Stream): void {
  const live = liveNow();
  const current = () => live() && !signal.aborted;
  let openedAt: number | null = null;
  const steady = () => wasSteady(openedAt, Date.now());
  readRoomLive(client, {
    id,
    signal,
    onOpen: () => {
      if (!current()) return;
      openedAt = Date.now();
      dispatch({ type: 'opened' });
    },
    onChanged: () => current() && onChanged(),
  })
    .then(() => current() && dispatch({ type: 'ended', steady: steady() }))
    .catch((error: unknown) => {
      if (!current()) return;
      logger.warn(
        '[together] the live stream failed',
        error instanceof Error ? error.name : 'unknown',
      );
      dispatch({ type: 'failed', retry: liveRetryable(error), steady: steady() });
    });
}

export function useRoomLive(
  id: string | null,
  client: Pick<ApiClient, 'stream'>,
  onChanged: () => void,
): boolean {
  const [state, dispatch] = useReducer(nextLive, LIVE_CLOSED);
  const changed = useRef(onChanged);
  changed.current = onChanged;
  // each room is shown afresh: a refusal of the one before says nothing of this one
  useEffect(() => {
    if (id === null) return undefined;
    dispatch({ type: 'show' });
    return () => dispatch({ type: 'hide' });
  }, [id]);
  const streaming = isStreaming(state) && id !== null;
  const { status, failures, opens } = state;
  useEffect(() => {
    if (!streaming || id === null) return undefined;
    const controller = new AbortController();
    const reads = readThrottle(() => changed.current());
    runStream({ id, client, signal: controller.signal, dispatch, onChanged: reads.ask });
    return () => {
      controller.abort();
      reads.stop();
    };
    // `opens` makes each stream its own: opening → open keeps the one stream
  }, [streaming, opens, id, client]);
  useEffect(() => {
    if (status !== 'waiting') return undefined;
    const wait = liveWaitMs({ status, failures, opens }, Math.random());
    const timer = setTimeout(() => dispatch({ type: 'waited' }), wait);
    return () => clearTimeout(timer);
  }, [status, failures, opens]);
  return isLiveUp(state);
}
