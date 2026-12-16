// "Chef is answering…" in the group chat, for everyone (US-307; docs/api.md, `answering`): which
// coaches the live stream says are answering, since when, and which of them the timeline shows. A
// coach shows until the stream says its turn ended, or for ANSWERING_MOST_MS at most (a server that
// stopped mid-turn never says so). It never shows for the person who asked while their own post's
// stream already shows that coach's reply coming, or their post is still sending to it: they see
// the reply arriving, so the line would say it twice. Pure.

import type { Coach } from '../coaches/coaches';
import { COACH_NAME } from '../coaches/strings';
import { listInWords } from '../lib/words';
import type { LiveEvent } from './live-events';
import type { PostsState } from './posts';
import { CHAT_COPY } from './strings';

export const ANSWERING_MOST_MS = 3 * 60_000;

/** Each coach answering now, with when the stream said so (ms since the epoch). */
export type Answering = ReadonlyMap<Coach, number>;

export const NOBODY_ANSWERING: Answering = new Map();

/** The state after one event: an `answering` on or off; anything else leaves it. */
export function withAnswering(state: Answering, event: LiveEvent, now: number): Answering {
  if (event.kind !== 'answering') return state;
  const rest = [...state].filter(([coach]) => coach !== event.coach);
  return new Map(event.on ? [...rest, [event.coach, now]] : rest);
}

/** The coaches the person's own posts already show answering, or are still sending to. */
export function askedHere(posts: Pick<PostsState, 'pending' | 'live'>): ReadonlySet<Coach> {
  const streaming = posts.live.flatMap((turn) =>
    turn.coach !== null && turn.reply.state === 'streaming' ? [turn.coach] : [],
  );
  const sending = posts.pending.flatMap((post) =>
    post.failed
      ? []
      : post.mentions.flatMap((mention) => (mention.type === 'coach' ? [mention.coach] : [])),
  );
  return new Set([...streaming, ...sending]);
}

/** The coaches the line names now, in the order they began. */
export function answeringShown(
  state: Answering,
  now: number,
  asked: ReadonlySet<Coach>,
): readonly Coach[] {
  return [...state]
    .filter(([coach, since]) => now - since < ANSWERING_MOST_MS && !asked.has(coach))
    .sort(([, a], [, b]) => a - b)
    .map(([coach]) => coach);
}

/** When the next coach shown now stops showing by time alone (ms since the epoch); null for none. */
export function nextExpiry(state: Answering, now: number): number | null {
  const ends = [...state.values()]
    .map((since) => since + ANSWERING_MOST_MS)
    .filter((end) => end > now);
  return ends.length === 0 ? null : Math.min(...ends);
}

/** The line's words for these coaches ("Chef is answering…"); null for none. */
export function answeringWords(coaches: readonly Coach[]): string | null {
  if (coaches.length === 0) return null;
  const names = listInWords(coaches.map((coach) => COACH_NAME[coach]));
  return CHAT_COPY.answering(names, coaches.length > 1);
}
