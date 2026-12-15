// The timeline (GET /v1/groups/current/chat): the room's messages and the server's event lines,
// merged in time order. docs/api.md has the shapes; cursors.ts has the cursors.
//
// A page (the newest, or one before a cursor) reads both sources back from where the cursor left
// each, merges them and keeps the newest `limit`; what it did not keep is where the next page starts.
// A poll (after a cursor) reads the event lines by seq, from the server's own table, and the room
// only when the server has written into it since (or is watching it): one read shared by the group.
//
// A line about a friend carries its cheers as the reader sees them (cheers/view.ts).
//
// When Automatos cannot be read, the page still holds the event lines, `messages` is "missing", and
// the cursors still ask for what was missed.

import { refusedWith, type CorePage } from '../automatos/index.js';
import { withCheers } from '../cheers/view.js';
import { utcOf } from '../automatos/shapes.js';
import { errorKindOf } from '../logger.js';
import type { Member } from '../groups/store.js';
import type { PersonId } from '../people/ids.js';
import { encodeCursor, type AfterCursor, type EventPos, type MessagePos } from './cursors.js';
import type { EventLine, LinesAsk } from './events-store.js';
import { byTime, eventItemOf, messageItemOf, type Item, type MessageItem, type Roster } from './items.js';
import { recoverRoom, roomFor, wantedOf, type SyncDeps } from './room-sync.js';
import type { RoomRow } from './rooms-store.js';
import type { SharedReads } from './shared-reads.js';
import { hidesLine, hidesMessage, quotedFor, seenAs, type View } from './visible.js';

/** A poll reads this many of the room's newest messages (Automatos's most). */
export const POLL_READ_LIMIT = 100;

export type Reader = Readonly<{
  groupId: string;
  personId: PersonId;
  members: readonly Member[];
  roster: Roster;
  /** What this reader may see (chat/visible.ts): applied after the shared reads. */
  view: View;
}>;

export type Timeline = Readonly<{
  items: readonly Item[];
  gone: readonly string[];
  before: string | null;
  after: string | null;
  more: boolean;
  messages: 'ok' | 'missing';
}>;

type Messages = Readonly<{ state: 'ok' | 'missing'; items: readonly MessageItem[]; hasMore: boolean }>;

const NO_MESSAGES: Messages = { state: 'ok', items: [], hasMore: false };
const EMPTY_PAGE: CorePage = { messages: [], hasMore: false, nextBefore: null };

function itemsOf(page: CorePage, roster: Roster): MessageItem[] {
  return page.messages.flatMap((message) => {
    const createdAt = utcOf(message.createdAt);
    return createdAt === null ? [] : [messageItemOf(message, createdAt, roster)];
  });
}

/** A page of the room, read for the person; a refusal as not found is recovered from once. */
async function readRoom(deps: SyncDeps, reader: Reader, roomId: string, before: string | null, limit: number): Promise<CorePage> {
  const ask = { roomId, personId: reader.personId, before, limit };
  try {
    return await deps.automatos.roomMessages(ask);
  } catch (error) {
    if (!refusedWith(error, 404)) throw error;
    const again = await recoverRoom(deps, reader.groupId, roomId, wantedOf(reader.members, deps));
    return again === null ? EMPTY_PAGE : deps.automatos.roomMessages({ ...ask, roomId: again });
  }
}

async function messagesBefore(deps: SyncDeps, reader: Reader, from: MessagePos, limit: number): Promise<Messages> {
  if (from === 'end') return NO_MESSAGES;
  try {
    const roomId = await roomFor(deps, { groupId: reader.groupId, members: reader.members, make: false });
    if (roomId === null) return NO_MESSAGES;
    const page = await readRoom(deps, reader, roomId, from === 'top' ? null : from.before, limit);
    return { state: 'ok', items: itemsOf(page, reader.roster), hasMore: page.hasMore };
  } catch (error) {
    deps.log.warn('room.read_failed', { group: reader.groupId, kind: errorKindOf(error) });
    return { state: 'missing', items: [], hasMore: false };
  }
}

function nextMessagePos(from: MessagePos, read: Messages, kept: readonly Item[]): MessagePos {
  if (read.state === 'missing' || from === 'end') return from;
  const shown = kept.filter((item) => item.kind === 'message');
  if (read.items.length > shown.length) return shown[0] === undefined ? from : { before: shown[0].id };
  const oldest = read.items[0];
  return read.hasMore && oldest !== undefined ? { before: oldest.id } : 'end';
}

function nextEventPos(from: EventPos, lines: readonly EventLine[], limit: number, kept: readonly Item[]): EventPos {
  if (from === 'end') return from;
  const shown = kept.filter((item) => item.kind === 'event');
  if (lines.length > shown.length) return shown[0] === undefined ? from : { at: shown[0].createdAt, id: shown[0].id };
  const oldest = lines.at(-1);
  return lines.length === limit && oldest !== undefined ? { at: oldest.createdAt.toISOString(), id: oldest.id } : 'end';
}

function linesAskOf(from: EventPos, limit: number): LinesAsk | null {
  if (from === 'end') return null;
  return from === 'top' ? { kind: 'newest', limit } : { kind: 'before', createdAt: new Date(from.at), id: from.id, limit };
}

export type PageFrom = Readonly<{ m: MessagePos; e: EventPos }>;

function afterOf(reader: Reader, seq: number, room: RoomRow | null, read: Messages): AfterCursor {
  const newest = read.items.at(-1);
  const changed = room === null ? 0 : room.changedSeq;
  return {
    g: reader.groupId,
    k: 'a',
    s: seq,
    c: read.state === 'ok' ? changed : 0,
    m: newest === undefined ? null : newest.id,
    t: newest === undefined ? null : newest.createdAt,
  };
}

/** The items the reader may see; the cursors are worked out before this, from everything read. */
function shownTo(view: View, items: readonly Item[], hidden: ReadonlySet<string>): Item[] {
  return items.flatMap((item): Item[] => {
    if (item.kind === 'event') return hidden.has(item.id) ? [] : [item];
    return hidesMessage(view, item) ? [] : [quotedFor(view, item)];
  });
}

const hiddenOf = (view: View, lines: readonly EventLine[]): ReadonlySet<string> =>
  new Set(lines.filter((line) => hidesLine(view, line)).map((line) => line.id));

/** A line as an item for the reader: a crown or round-up cut to those on the score board. */
const itemFor = (reader: Reader, line: EventLine) => eventItemOf(seenAs(reader.view, line) ?? line, reader.roster);

/** The newest page (`from` both 'top'), or the page before a cursor. */
export async function pageOf(deps: SyncDeps, reader: Reader, from: PageFrom, limit: number): Promise<Timeline> {
  const seq = await deps.chat.events.lastSeqOf(reader.groupId);
  const room = await deps.chat.rooms.roomOf(reader.groupId);
  const read = await messagesBefore(deps, reader, from.m, limit);
  const ask = linesAskOf(from.e, limit);
  const lines = ask === null ? [] : await deps.chat.events.eventLinesOf(reader.groupId, ask);
  const kept = [...read.items, ...lines.map((line) => itemFor(reader, line))].sort(byTime).slice(-limit);
  const m = nextMessagePos(from.m, read, kept);
  const e = nextEventPos(from.e, lines, limit, kept);
  const top = from.m === 'top' && from.e === 'top';
  return {
    items: await withCheers(deps, reader, shownTo(reader.view, kept, hiddenOf(reader.view, lines))),
    gone: [],
    before: m === 'end' && e === 'end' ? null : encodeCursor({ g: reader.groupId, k: 'b', m, e }),
    after: top ? encodeCursor(afterOf(reader, seq, room, read)) : null,
    more: false,
    messages: read.state,
  };
}

type Newer = Readonly<{ state: 'ok' | 'missing'; items: readonly MessageItem[]; more: boolean; c: number; m: string | null; t: string | null }>;

export type PollDeps = SyncDeps & Readonly<{ reads: SharedReads }>;

function newerThan(items: readonly MessageItem[], cursor: AfterCursor): MessageItem[] {
  const index = cursor.m === null ? -1 : items.findIndex((item) => item.id === cursor.m);
  if (index >= 0) return items.slice(index + 1);
  return cursor.t === null ? [...items] : items.filter((item) => item.createdAt > (cursor.t ?? ''));
}

/** The room to read for a poll, or null when nothing was written since the cursor. */
function roomToRead(room: RoomRow | null, cursor: AfterCursor, now: Date): Readonly<{ roomId: string; watching: boolean }> | null {
  if (room === null || room.roomId === null) return null;
  const watching = room.watchUntil !== null && room.watchUntil > now;
  return room.changedSeq > cursor.c || watching ? { roomId: room.roomId, watching } : null;
}

function newerOf(items: readonly MessageItem[], cursor: AfterCursor, changedSeq: number, limit: number): Newer {
  const newer = newerThan(items, cursor);
  const taken = newer.slice(0, limit);
  const last = taken.at(-1);
  const more = newer.length > limit;
  return {
    state: 'ok',
    items: taken,
    more,
    c: more ? cursor.c : changedSeq,
    m: last === undefined ? cursor.m : last.id,
    t: last === undefined ? cursor.t : last.createdAt,
  };
}

async function newerMessages(deps: PollDeps, reader: Reader, room: RoomRow | null, cursor: AfterCursor, limit: number): Promise<Newer> {
  const now = deps.now();
  const unchanged: Newer = { state: 'ok', items: [], more: false, c: cursor.c, m: cursor.m, t: cursor.t };
  const toRead = roomToRead(room, cursor, now);
  if (toRead === null || room === null) return unchanged;
  try {
    const page = await deps.reads.newest(
      { groupId: reader.groupId, seq: room.changedSeq, watching: toRead.watching, at: now.getTime() },
      () => readRoom(deps, reader, toRead.roomId, null, POLL_READ_LIMIT),
    );
    return newerOf(itemsOf(page, reader.roster), cursor, room.changedSeq, limit);
  } catch (error) {
    deps.log.warn('room.read_failed', { group: reader.groupId, kind: errorKindOf(error) });
    return { ...unchanged, state: 'missing' };
  }
}

/** Everything newer than an `after` cursor. */
export async function pollOf(deps: PollDeps, reader: Reader, cursor: AfterCursor, limit: number): Promise<Timeline> {
  const room = await deps.chat.rooms.roomOf(reader.groupId);
  const lastSeq = await deps.chat.events.lastSeqOf(reader.groupId);
  const lines = await deps.chat.events.eventLinesOf(reader.groupId, { kind: 'after', seq: cursor.s, limit: limit + 1 });
  const taken = lines.slice(0, limit);
  const linesMore = lines.length > limit;
  const s = linesMore ? (taken.at(-1)?.seq ?? cursor.s) : Math.max(lastSeq, cursor.s, taken.at(-1)?.seq ?? 0);
  const messages = await newerMessages(deps, reader, room, cursor, limit);
  // A line the reader may not see is listed as gone: it may have been shown before a switch changed.
  const hidden = hiddenOf(reader.view, taken);
  const gone = taken.filter((line) => line.removed || hidden.has(line.id)).map((line) => line.id);
  const events = taken.filter((line) => !line.removed && !hidden.has(line.id)).map((line) => itemFor(reader, line));
  const after: AfterCursor = { g: reader.groupId, k: 'a', s, c: messages.c, m: messages.m, t: messages.t };
  return {
    items: await withCheers(deps, reader, shownTo(reader.view, [...events, ...messages.items].sort(byTime), new Set())),
    gone,
    before: null,
    after: encodeCursor(after),
    more: linesMore || messages.more,
    messages: messages.state,
  };
}
