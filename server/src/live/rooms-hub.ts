// The streams of the rooms people train in (docs/api.md, GET /v1/together/{id}/live), in this process.
// The chat's hub (hub.ts) is the pattern and is not touched by this one: rooms have a channel of their
// own (channel.ts ROOMS_CHANNEL), and their streams are counted apart from the chat's.
//
// A stream says only `changed` and `: keep`, and says `changed` only when what its own reader would now
// read is different. Before a room's streams are told anything, one read (audience.readersOf) gives, for
// each person holding one, what they see of the room now as one text, or nothing when they may not see
// it. The stream holds the text it was last told of; the same text again says nothing. So a change by
// someone the reader blocked, or who blocked them, passes without a word, and nobody here has to know
// who made it.
//
// A stream ends when its reader may no longer see the room (their membership ended, their delete all
// began), when they were in the room and are not now, when the room is over (after a last `changed`), when
// it has lasted STREAM_MOST_MS, when its person opens more than PER_PERSON (their oldest goes), when the
// phone goes away, when a read fails and when the server stops.
//
// A room is read again when the rooms' channel names it, when anything is said on the chat's channel for
// its group (which is how a membership's end and a delete all are told), when the listener comes back, and
// once as each stream opens, for what happened between the route's read and the stream being held. Reads
// of one room never overlap: news that comes during one is read after it.

import { errorKindOf, type Logger } from '../logger.js';
import { changedText, COALESCE_MS, KEEP_MS, KEEP_TEXT, PER_PERSON, STREAM_MOST_MS, type HubTuning, type Sink } from './hub.js';

/** What a person sees of a room now: whether they are in it, whether it is over, and all of it that can change as one text. */
export type RoomReader = Readonly<{ inIt: boolean; over: boolean; print: string }>;

export type RoomAudience = Readonly<{
  /** By person id, those of these people who may see the room now (together/live-view.ts). */
  readersOf: (roomId: string, personIds: readonly string[]) => Promise<ReadonlyMap<string, RoomReader>>;
}>;

export type RoomsTuning = Readonly<Pick<HubTuning, 'keepMs' | 'streamMostMs' | 'perPerson' | 'coalesceMs'>>;
export type RoomsHubOptions = Readonly<{ audience: RoomAudience; log: Logger; tuning?: Partial<RoomsTuning> }>;

/** Who opens a stream, and what they were shown of the room as they did. */
export type RoomWatcher = Readonly<{ personId: string; groupId: string; roomId: string; inIt: boolean; print: string }>;

export type RoomsHub = Readonly<{
  /** Opens a stream; the returned function closes it (the phone went away). */
  open: (who: RoomWatcher, sink: Sink) => () => void;
  /** Something in the room changed. */
  room: (roomId: string) => void;
  /** Something in the group did: a membership may have ended. */
  group: (groupId: string) => void;
  /** The listener came back after it was lost: every room is read again. */
  back: () => void;
  stop: () => void;
  size: () => number;
}>;

type Stream = RoomWatcher & Readonly<{ id: number; sink: Sink; ends: NodeJS.Timeout }>;

/** The hub's own state, held by one hub and changed only by the functions below. */
type State = {
  readonly options: RoomsHubOptions;
  readonly tuning: RoomsTuning;
  readonly waking: Map<string, NodeJS.Timeout>; // one timer a room
  readonly reading: Set<string>; // rooms being read now
  readonly again: Set<string>; // rooms with news since their read began
  streams: readonly Stream[];
  keep: NodeJS.Timeout | null;
  stopped: boolean;
  ids: number;
};

const watching = (state: State, roomId: string): Stream[] => state.streams.filter((one) => one.roomId === roomId);

function close(state: State, id: number): void {
  const stream = state.streams.find((one) => one.id === id);
  if (stream === undefined) return;
  state.streams = state.streams.filter((one) => one.id !== id);
  clearTimeout(stream.ends);
  stream.sink.end();
  if (state.streams.length === 0 && state.keep !== null) {
    clearInterval(state.keep);
    state.keep = null;
  }
}

/** What one stream is told of a read: closed, told, or nothing. */
function tell(state: State, stream: Stream, reader: RoomReader | undefined): void {
  if (reader === undefined || (stream.inIt && !reader.inIt)) return close(state, stream.id);
  if (reader.over || reader.print !== stream.print) stream.sink.write(changedText());
  if (reader.over) return close(state, stream.id);
  state.streams = state.streams.map((one) => (one.id === stream.id ? { ...one, inIt: reader.inIt, print: reader.print } : one));
}

async function read(state: State, roomId: string): Promise<void> {
  const people = [...new Set(watching(state, roomId).map((one) => one.personId))];
  if (people.length === 0 || state.stopped) return;
  try {
    const readers = await state.options.audience.readersOf(roomId, people);
    // a stream opened during the read is not among them: its own read comes next
    for (const stream of watching(state, roomId).filter((one) => people.includes(one.personId))) tell(state, stream, readers.get(stream.personId));
  } catch (error) {
    state.options.log.error('live.failed', { call: 'room', kind: errorKindOf(error) });
    watching(state, roomId).forEach((one) => close(state, one.id)); // never told without the check; the phones poll, then open again
  }
}

async function wake(state: State, roomId: string): Promise<void> {
  state.waking.delete(roomId);
  if (state.reading.has(roomId)) {
    state.again.add(roomId);
    return;
  }
  state.reading.add(roomId);
  await read(state, roomId);
  state.reading.delete(roomId);
  if (state.again.delete(roomId)) schedule(state, roomId);
}

function schedule(state: State, roomId: string): void {
  if (state.stopped || state.waking.has(roomId) || watching(state, roomId).length === 0) return;
  const timer = setTimeout(() => void wake(state, roomId), state.tuning.coalesceMs);
  timer.unref();
  state.waking.set(roomId, timer);
}

function keepAlive(state: State): void {
  if (state.keep !== null) return;
  state.keep = setInterval(() => state.streams.forEach((one) => one.sink.write(KEEP_TEXT)), state.tuning.keepMs);
  state.keep.unref();
}

function open(state: State, who: RoomWatcher, sink: Sink): () => void {
  if (state.stopped) {
    sink.end();
    return () => undefined;
  }
  const theirs = state.streams.filter((one) => one.personId === who.personId);
  theirs.slice(0, Math.max(0, theirs.length - state.tuning.perPerson + 1)).forEach((one) => close(state, one.id));
  state.ids += 1;
  const id = state.ids;
  const ends = setTimeout(() => close(state, id), state.tuning.streamMostMs);
  ends.unref();
  state.streams = [...state.streams, { ...who, id, sink, ends }];
  keepAlive(state);
  sink.write(changedText());
  schedule(state, who.roomId);
  return () => close(state, id);
}

function stop(state: State): void {
  state.stopped = true;
  state.waking.forEach((timer) => clearTimeout(timer));
  state.waking.clear();
  state.streams.forEach((one) => close(state, one.id));
}

const roomsOf = (streams: readonly Stream[]): readonly string[] => [...new Set(streams.map((one) => one.roomId))];

export function createRoomsHub(options: RoomsHubOptions): RoomsHub {
  const state: State = {
    options,
    tuning: { keepMs: KEEP_MS, streamMostMs: STREAM_MOST_MS, perPerson: PER_PERSON, coalesceMs: COALESCE_MS, ...options.tuning },
    waking: new Map(),
    reading: new Set(),
    again: new Set(),
    streams: [],
    keep: null,
    stopped: false,
    ids: 0,
  };
  const wakeAll = (streams: readonly Stream[]): void => roomsOf(streams).forEach((roomId) => schedule(state, roomId));
  return Object.freeze({
    open: (who: RoomWatcher, sink: Sink) => open(state, who, sink),
    room: (roomId: string) => schedule(state, roomId),
    group: (groupId: string) => wakeAll(state.streams.filter((one) => one.groupId === groupId)),
    back: () => wakeAll(state.streams),
    stop: () => stop(state),
    size: () => state.streams.length,
  });
}
