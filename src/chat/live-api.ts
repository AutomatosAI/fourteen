// The chat's live stream through the one client (US-307; docs/api.md, GET
// /v1/groups/current/chat/live): opened with the bearer like every call (so fetch, never
// EventSource), read as it arrives through live-events.ts until the server ends it or the caller
// aborts. The server keeps the line open with a comment every 20 seconds and ends a stream after 15
// minutes, so a stream silent for three of those, or open past 16 minutes, is taken as cut off.

import type { ApiClient } from '../api/client';
import { isApiError } from '../api/errors';
import { isRetryable } from '../api/query-client';
import { liveChunks, type LiveEvent } from './live-events';
import { chatRoutes } from './routes';

/** No byte for this long ends the stream: three of the server's 20-second keep-alives missed. */
export const LIVE_IDLE_MS = 65_000;
/** The server ends a stream after 15 minutes; one open past 16 is taken as cut off. */
export const LIVE_MOST_MS = 16 * 60_000;

export type LiveRead = Readonly<{
  signal: AbortSignal;
  /** The server answered OK: the stream is up. */
  onOpen: () => void;
  onEvent: (event: LiveEvent) => void;
}>;

/** Reads one stream to its end; throws what opening or reading it throws. */
export async function readLive(client: Pick<ApiClient, 'stream'>, read: LiveRead): Promise<void> {
  const response = await client.stream(chatRoutes.live, {
    signal: read.signal,
    idleTimeoutMs: LIVE_IDLE_MS,
    maxDurationMs: LIVE_MOST_MS,
  });
  read.onOpen();
  const take = liveChunks(read.onEvent);
  for await (const chunk of response.chunks()) take(chunk);
}

/**
 * Whether waiting can help after the stream failed: a network failure, a cut-off stream, a 5xx or
 * a limit can; no group, no consent, deleting everything, or a refused sign-in cannot (a 401 has
 * already gone to the one sign-out path in the client).
 */
export function liveRetryable(error: unknown): boolean {
  return isRetryable(error) || (isApiError(error) && error.kind === 'limit');
}
