// The open chat's poll (C-10; docs/api.md, The group chat: `after`, `more`): one poll at a time on
// one schedule. A poll asks from the timeline's cursor; a page that says `more` is asked after at
// once with the new `after` it brought (kept here, not read back from a render that has not
// happened yet), a few times at most. While the live stream is up (use-live.ts) the schedule's
// wait is LIVE_POLL_MS instead, and a `changed` asks at once. The next poll is counted from the end of the last one: every
// POLL_MS while reads go, and after a failed read twice as long each time, to POLL_MOST_MS, back to
// POLL_MS on the first good read. Pure over its ports (use-chat.ts wires the client and the timer).

import type { Page } from './schemas';

/** How often the open chat asks for what is new while reads go. */
export const POLL_MS = 5_000;
/** How often it asks while the live stream is up (US-307): a net under the stream's `changed`. */
export const LIVE_POLL_MS = 60_000;
/** The longest wait between polls after reads fail. */
export const POLL_MOST_MS = 60_000;
/** A poll that says `more` asks again at once, this many reads at most in one poll. */
export const MORE_MOST = 5;

export type PollResult = 'ok' | 'failed';

/**
 * How long to wait before the next poll, from the last wait and how the last poll went. `every`
 * is the wait while reads go: POLL_MS, or LIVE_POLL_MS while the live stream is up.
 */
export function nextPollWait(
  lastWait: number,
  result: PollResult,
  every: number = POLL_MS,
): number {
  if (result === 'ok') return every;
  return Math.min(Math.max(lastWait, every) * 2, Math.max(POLL_MOST_MS, every));
}

export type CatchUp = Readonly<{
  /** The timeline's cursor when the poll starts; null until the newest page has been read. */
  from: string | null;
  read: (at: Readonly<{ after: string }>) => Promise<Page>;
  /** Applies a page; `startedAt` is when the read that brought it began. */
  apply: (page: Page, startedAt: number) => void;
  /** False once the chat has left the screen or the person has left. */
  alive: () => boolean;
  now: () => number;
}>;

/**
 * One poll: reads from `from`, and while a page says `more`, again at once from the `after` it
 * brought. Throws what a read throws (the caller counts it as failed).
 */
export async function catchUp(input: CatchUp): Promise<void> {
  let after = input.from;
  for (let round = 0; round < MORE_MOST; round += 1) {
    if (after === null || !input.alive()) return;
    const startedAt = input.now();
    const page = await input.read({ after });
    if (!input.alive()) return;
    input.apply(page, startedAt);
    if (!page.more) return;
    after = page.after ?? after;
  }
}
