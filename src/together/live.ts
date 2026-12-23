// A room's live stream (docs/api.md, GET /v1/together/{id}/live), through the one client, as the
// chat's is read (src/chat/live-api.ts): `changed` says only to read the room again. Also the rule
// for how often: at most once in 2 seconds, and the last `changed` is never lost. Pure over its
// ports.

import type { ApiClient } from '../api/client';
import { LIVE_IDLE_MS, LIVE_MOST_MS } from '../chat/live-api';
import { liveChunks } from '../chat/live-events';
import { togetherRoutes } from './routes';

export const READ_GAP_MS = 2_000;
/** Read this often while there is no stream, and this often beside one. */
export const READ_WITHOUT_STREAM_MS = 5_000;
export const READ_BESIDE_STREAM_MS = 60_000;

/**
 * How long until a room is next read on the clock; not at all off screen. Under a limit it is read
 * when the limit lifts, `limitedMs` from now: a `changed` passed over meanwhile is read then.
 */
export function readEvery(on: boolean, up: boolean, limitedMs = 0): number | false {
  if (!on) return false;
  if (limitedMs > 0) return limitedMs;
  return up ? READ_BESIDE_STREAM_MS : READ_WITHOUT_STREAM_MS;
}

export async function readRoomLive(
  client: Pick<ApiClient, 'stream'>,
  input: Readonly<{ id: string; signal: AbortSignal; onOpen: () => void; onChanged: () => void }>,
): Promise<void> {
  const response = await client.stream(togetherRoutes.live, {
    params: { id: input.id },
    signal: input.signal,
    idleTimeoutMs: LIVE_IDLE_MS,
    maxDurationMs: LIVE_MOST_MS,
  });
  input.onOpen();
  const take = liveChunks((event) => {
    if (event.kind === 'changed') input.onChanged();
  });
  for await (const chunk of response.chunks()) take(chunk);
}

export type Throttle = Readonly<{ ask: () => void; stop: () => void }>;

/** `read` at most once in READ_GAP_MS; asked again meanwhile, once more when the gap is over. */
export function readThrottle(read: () => void, now: () => number = Date.now): Throttle {
  let last = -READ_GAP_MS;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const run = () => {
    timer = null;
    last = now();
    read();
  };
  return Object.freeze({
    ask: () => {
      if (timer !== null) return;
      const wait = last + READ_GAP_MS - now();
      if (wait <= 0) run();
      else timer = setTimeout(run, wait);
    },
    stop: () => {
      if (timer !== null) clearTimeout(timer);
      timer = null;
    },
  });
}
