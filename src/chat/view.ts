// The group chat as rows to draw (C-10, C-11, Components 2): the timeline's items in time order with
// a day line wherever the phone's local date changes, then what this phone is doing that the
// timeline does not hold yet: the person's posts still sending or not sent, and the coaches'
// replies streaming in their own bubbles (gone once the timeline holds the reply's item, or once a
// reply that ended with no item has been followed by a poll that began after it ended: the timeline
// is the truth, and the server may still have saved it), and the safety card for the writer only.
// An event line about a friend carries its cheers (src/cheers/view.ts).
// A message that quotes another shows the quote, or "Hidden message" when the server marks it
// `replyHidden` (its writer is someone the reader blocked). A friend's and a coach's rows carry
// the item's id (and the friend's memberId) for the long press's Report and Block (actions.ts).
// Coach words are the screened ones (schemas.ts, reply.ts). A photo (US-209) is a row of its own
// (photo-rows.ts): a photo line, or a check-in that carries one; a message's picture rides on its
// row. Pure.

import { cheerOf, type CheerView } from '../cheers/view';
import { clockTime } from '../lib/calendar';
import { localDateOf } from '../lib/local-day';
import { dayLabel } from '../coaches/thread-view';
import type { Coach } from '../coaches/coaches';
import type { ReplyState } from '../coaches/reply';
import type { SendTopic } from '../safety/gate';
import type { PhotoRef } from '../photos/schemas';
import type { CoachTurn } from './post-stream';
import { COACH_NAME } from '../coaches/strings';
import { photoRow, withPicture, type PhotoRow } from './photo-rows';
import type { ChatItem, RoundUp } from './schemas';
import { CHAT_COPY } from './strings';
import { eventWords } from './words';

/** A message's picture (US-209): set only when the message has one, or had one now deleted. */
export type Picture = Readonly<{ photo?: PhotoRef; photoGone?: true }>;

export type ChatRow =
  | Readonly<{ kind: 'day'; key: string; label: string }>
  | PhotoRow
  /** cheer: the line's cheers when it is about a friend (US-207); null otherwise. */
  | Readonly<{
      kind: 'event';
      key: string;
      text: string;
      time: string;
      cheer: CheerView | null;
      /** The Monday of the week a `dinners_shared` line opens. */
      dinnersWeek?: string;
    }>
  | Readonly<{ kind: 'roundUp'; key: string; roundUp: RoundUp }>
  | (Readonly<{ kind: 'own'; key: string; text: string; time: string; quote: Quote | null }> &
      Picture)
  /** name: null when the writer was erased, or is none of the coaches. */
  | (Readonly<{
      kind: 'friend';
      key: string;
      /** The timeline item's id (a report names it). */
      itemId: string;
      /** The writer's memberId in this group (a block names it); null when there is none. */
      memberId: string | null;
      name: string | null;
      text: string;
      time: string;
      quote: Quote | null;
    }> &
      Picture)
  | Readonly<{
      kind: 'coach';
      key: string;
      /** The timeline item's id; null while the reply streams and the timeline does not hold it. */
      itemId: string | null;
      coach: Coach | null;
      text: string;
      time: string;
      end: ReplyState;
    }>
  | Readonly<{ kind: 'removed'; key: string; time: string }>
  | Readonly<{ kind: 'held'; key: string; time: string }>
  | Readonly<{
      kind: 'pending';
      key: string;
      localId: string;
      text: string;
      failed: boolean;
      previewUri?: string;
    }>
  | Readonly<{ kind: 'safety'; key: string; topic: SendTopic }>
  | Readonly<{ kind: 'stopped'; key: string }>;

/** A post this phone has made that the timeline does not hold yet. */
export type Pending = Readonly<{
  localId: string;
  text: string;
  failed: boolean;
  /** The photo it carries (US-209): its redrawn file, shown while it sends. */
  previewUri?: string;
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
  /** This phone's own cheer taps by event id, shown until the server's answer agrees. */
  cheered?: ReadonlyMap<string, boolean>;
}>;

type MessageItem = Extract<ChatItem, { kind: 'message' }>;

/**
 * A quoted message (`replyTo`): hidden when the server marks it (its writer is someone the reader
 * blocked: no text, no name); else who wrote it and its words, while the timeline holds it with
 * words; nothing otherwise.
 */
export type Quote = Readonly<{ kind: 'hidden' }> | Readonly<{ kind: 'shown'; text: string }>;

const HIDDEN: Quote = Object.freeze({ kind: 'hidden' });

function authorName(item: MessageItem): string {
  if (item.author === null) return CHAT_COPY.someone;
  if (item.author.type === 'member') return item.author.displayName;
  return item.author.coach === null ? CHAT_COPY.someCoach : COACH_NAME[item.author.coach];
}

/** The quote a message shows, from the messages the timeline holds by id. */
export function quoteOf(item: MessageItem, byId: ReadonlyMap<string, MessageItem>): Quote | null {
  if (item.replyTo === null || item.replyTo === undefined) return null;
  if (item.replyHidden === true) return HIDDEN;
  const quoted = byId.get(item.replyTo);
  if (quoted === undefined || quoted.removed || quoted.held || quoted.text === null) return null;
  return { kind: 'shown', text: CHAT_COPY.quote(authorName(quoted), quoted.text) };
}

function coachRow(item: MessageItem, coach: Coach | null, time: string): ChatRow {
  if (item.held) return { kind: 'held', key: item.id, time };
  const end = item.failed ? 'failed' : 'done';
  return { kind: 'coach', key: item.id, itemId: item.id, coach, text: item.text ?? '', time, end };
}

function personRow(item: MessageItem, text: string, time: string, quote: Quote | null): ChatRow {
  const author = item.author?.type === 'member' ? item.author : null;
  const picture = withPicture(item);
  if (author?.you === true) return { kind: 'own', key: item.id, text, time, quote, ...picture };
  return {
    ...picture,
    kind: 'friend',
    key: item.id,
    itemId: item.id,
    memberId: author?.memberId ?? null,
    name: author?.displayName ?? null,
    text,
    time,
    quote,
  };
}

type ById = ReadonlyMap<string, MessageItem>;
type Cheered = ReadonlyMap<string, boolean>;

function messageRow(item: MessageItem, time: string, byId: ById): ChatRow {
  if (item.removed) return { kind: 'removed', key: item.id, time };
  if (item.author?.type === 'coach') return coachRow(item, item.author.coach, time);
  if (item.held) return { kind: 'held', key: item.id, time };
  if (item.text === null) return { kind: 'removed', key: item.id, time };
  return personRow(item, item.text, time, quoteOf(item, byId));
}

function itemRow(item: ChatItem, byId: ById, cheered: Cheered, today: string): ChatRow | null {
  const time = clockTime(new Date(item.createdAt));
  if (item.kind === 'message') return messageRow(item, time, byId);
  if (item.type === 'round_up') return { kind: 'roundUp', key: item.id, roundUp: item.data };
  const text = eventWords(item, today);
  const cheer = cheerOf(item, cheered.get(item.id));
  const photo = photoRow(item, { text, time, cheer });
  if (photo !== null) return photo;
  if (text === null) return null;
  const opens = item.type === 'dinners_shared' ? { dinnersWeek: item.data.week } : {};
  return { kind: 'event', key: item.id, text, time, cheer, ...opens };
}

function messagesById(items: readonly ChatItem[]): ById {
  const messages = items.filter((item): item is MessageItem => item.kind === 'message');
  return new Map(messages.map((item) => [item.id, item]));
}

function withDays(items: readonly ChatItem[], now: Date, cheered: Cheered): readonly ChatRow[] {
  const byId = messagesById(items);
  const today = localDateOf(now);
  let lastDay = '';
  return items.flatMap((item) => {
    const row = itemRow(item, byId, cheered, today);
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
    itemId: null,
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
    ...(post.previewUri === undefined ? {} : { previewUri: post.previewUri }),
  }));
  const live = input.live
    .filter((turn) => showsLiveTurn(turn, held, input.polledFrom))
    .map((turn) => liveRow(turn, input.now));
  const safety: readonly ChatRow[] =
    input.safety === null ? [] : [{ kind: 'safety', key: 'safety', topic: input.safety }];
  const stopped: readonly ChatRow[] = input.stopped ? [{ kind: 'stopped', key: 'stopped' }] : [];
  const cheered = input.cheered ?? new Map<string, boolean>();
  return [...withDays(input.items, input.now, cheered), ...pending, ...safety, ...live, ...stopped];
}

/**
 * The row a tap on a push asked for (its item's id), while the rows hold it; null when they do not
 * (the item is gone, or older than what is held): the chat then shows its newest.
 */
export function focusRow(rows: readonly ChatRow[], itemId: string | null): string | null {
  if (itemId === null) return null;
  return rows.some((row) => row.key === itemId) ? itemId : null;
}
