// The server's limits on a room's calls (docs/api.md, "Train together": on 429 the app waits for
// Retry-After). A write asked for by a press waits it out and is sent again, its key busy meanwhile;
// one that would wait too long, or that named no time, is said as any refusal is. The stream waits
// until it lifts before it opens again. Pure over its ports.

import { isApiError } from '../api/errors';
import { LIMIT_UNKNOWN_WAIT_MS } from '../api/query-client';
import type { Live } from '../session/generation';

/** The longest a pressed key waits before it says so instead: the write limit gives one back in 6 s. */
export const WRITE_WAIT_MOST_MS = 30_000;
/** How often one press is sent at most. */
export const WRITE_TRIES = 3;

export type WaitPorts = Readonly<{ now: () => number; wait: (ms: number) => Promise<void> }>;

const REAL: WaitPorts = Object.freeze({
  now: Date.now,
  wait: (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
});

/** When a limit lets the next call through, on the phone's clock; null for any other failure. */
export function liftsAt(error: unknown, now: number): number | null {
  if (!isApiError(error) || error.kind !== 'limit') return null;
  return error.retryAt ?? now + LIMIT_UNKNOWN_WAIT_MS;
}

/** How long a refused write waits to be sent again; null when it is not to be. */
function waitOf(error: unknown, now: number): number | null {
  const lifts = liftsAt(error, now);
  if (lifts === null || lifts - now > WRITE_WAIT_MOST_MS) return null;
  return Math.max(0, lifts - now);
}

/** Makes a room's call, waiting out a limit while the session is still the phone's. */
export async function pastLimits<T>(
  live: Live,
  call: () => Promise<T>,
  ports: WaitPorts = REAL,
): Promise<T> {
  for (let tries = 1; ; tries += 1) {
    try {
      return await call();
    } catch (error) {
      const wait = waitOf(error, ports.now());
      if (wait === null || tries >= WRITE_TRIES) throw error;
      await ports.wait(wait);
      if (!live()) throw error;
    }
  }
}
