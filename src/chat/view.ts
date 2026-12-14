// The group chat as rows to draw (C-10, C-11, Components 2): the timeline's items in time order with
// a day line wherever the phone's local date changes, then what this phone is doing that the
// timeline does not hold yet: the person's posts still sending or not sent, and the coaches'
// replies streaming in their own bubbles (gone once the timeline holds the reply's item, or once a
// reply that ended with no item has been followed by a poll that began after it ended: the timeline
// is the truth, and the server may still have saved it), and the safety card for the writer only.
// Coach words are the screened ones (schemas.ts, reply.ts). Pure.

import { clockTime } from '../lib/calendar';
import { localDateOf } from '../lib/local-day';
import { dayLabel } from '../coaches/thread-view';
import type { Coach } from '../coaches/coaches';
import type { ReplyState } from '../coaches/reply';
import type { SendTopic } from '../safety/gate';
import type { CoachTurn } from './post-stream';
import type { ChatItem, RoundUp } from './schemas';
import { eventWords } from './words';

export type ChatRow =
  | Readonly<{ kind: 'day'; key: string; label: string }>
  | Readonly<{ kind: 'event'; key: string; text: string; time: string }>
  | Readonly<{ kind: 'roundUp'; key: string; roundUp: RoundUp }>
  | Readonly<{ kind: 'own'; key: string; text: string; time: string }>
  /** name: null when the writer was erased, or is none of the three coaches. */
  | Readonly<{ kind: 'friend'; key: string; name: string | null; text: string; time: string }>
  | Readonly<{
      kind: 'coach';
      key: string;
      coach: Coach | null;
      text: string;
      time: string;
      end: ReplyState;
    }>
  | Readonly<{ kind: 'removed'; key: string; time: string }>
  | Readonly<{ kind: 'held'; key: string; time: string }>
  | Readonly<{ kind: 'pending'; key: string; localId: string; text: string; failed: boolean }>
  | Readonly<{ kind: 'safety'; key: string; topic: SendTopic }>
  | Readonly<{ kind: 'stopped'; key: string }>;

/** A post this phone has made that the timeline does not hold yet. */
export type Pending = Readonly<{
  localId: string;
  text: string;
  failed: boolean;
}>;

/** A coach's reply this phone is streaming; dropped once the timeline holds `itemId`. */
export type LiveTurn = CoachTurn &
  Readonly<{
    key: string;
    /** When the reply stopped streaming (ms since the epoch); null while it streams. */
    endedAt: number | null;
  }>;

export type ChatViewInput = Readonly<{
  items: readonly ChatItem[];
  pending: readonly Pending[];
  live: readonly LiveTurn[];
  safety: SendTopic | null;
  stopped: boolean;
  now: Date;
  /** When the latest poll applied to the timeline began (ms since the epoch); null before any. */
  polledFrom: number | null;
}>;

type MessageItem = Extract<ChatItem, { kind: 'message' }>;

function coachRow(item: MessageItem, coach: Coach, time: string): ChatRow {
  if (item.held) return { kind: 'held', key: item.id, time };
  const end = item.failed ? 'failed' : 'done';
  return { kind: 'coach', key: item.id, coach, text: item.text ?? '', time, end };
}

function personRow(item: MessageItem, text: string, time: string): ChatRow {
  const author = item.author?.type === 'member' ? item.author : null;
  if (author?.you === true) return { kind: 'own', key: item.id, text, time };
  return { kind: 'friend', key: item.id, name: author?.displayName ?? null, text, time };
}

function messageRow(item: MessageItem, time: string): ChatRow {
  if (item.removed) return { kind: 'removed', key: item.id, time };
  if (item.author?.type === 'coach') return coachRow(item, item.author.coach, time);
  if (item.text === null) return { kind: 'removed', key: item.id, time };
  return personRow(item, item.text, time);
}

function itemRow(item: ChatItem): ChatRow | null {
  const time = clockTime(new Date(item.createdAt));
  if (item.kind === 'message') return messageRow(item, time);
  if (item.type === 'round_up') return { kind: 'roundUp', key: item.id, roundUp: item.data };
  const text = eventWords(item);
  return text === null ? null : { kind: 'event', key: item.id, text, time };
}

function withDays(items: readonly ChatItem[], now: Date): readonly ChatRow[] {
  let lastDay = '';
  return items.flatMap((item) => {
    const row = itemRow(item);
    if (row === null) return [];
    const at = new Date(item.createdAt);
    const day = localDateOf(at);
    if (day === lastDay) return [row];
    lastDay = day;
    return [{ kind: 'day', key: `day-${day}`, label: dayLabel(at, now) } as const, row];
  });
}

function liveRow(turn: LiveTurn, now: Date): ChatRow {
  const time = clockTime(now);
  if (turn.reply.screened.held) return { kind: 'held', key: turn.key, time };
  const { state, screened } = turn.reply;
  return {
    kind: 'coach',
    key: turn.key,
    coach: turn.coach,
    text: screened.shown,
    time,
    end: state,
  };
}

/**
 * Whether a coach's live bubble still shows: not once the timeline holds its item, and not once it
 * ended with no item and a poll that began after it ended has been applied (the timeline then
 * holds the reply if the server kept it). While it streams, it shows.
 */
export function showsLiveTurn(
  turn: LiveTurn,
  held: ReadonlySet<string>,
  polledFrom: number | null,
): boolean {
  if (turn.itemId !== null) return !held.has(turn.itemId);
  if (turn.reply.state === 'streaming' || turn.endedAt === null) return true;
  return polledFrom === null || polledFrom <= turn.endedAt;
}

export function chatRows(input: ChatViewInput): readonly ChatRow[] {
  const held = new Set(input.items.map((item) => item.id));
  const pending: readonly ChatRow[] = input.pending.map((post) => ({
    kind: 'pending',
    key: post.localId,
    localId: post.localId,
    text: post.text,
    failed: post.failed,
  }));
  const live = input.live
    .filter((turn) => showsLiveTurn(turn, held, input.polledFrom))
    .map((turn) => liveRow(turn, input.now));
  const safety: readonly ChatRow[] =
    input.safety === null ? [] : [{ kind: 'safety', key: 'safety', topic: input.safety }];
  const stopped: readonly ChatRow[] = input.stopped ? [{ kind: 'stopped', key: 'stopped' }] : [];
  return [...withDays(input.items, input.now), ...pending, ...safety, ...live, ...stopped];
}
