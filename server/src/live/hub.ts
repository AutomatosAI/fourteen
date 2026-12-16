// The live chat's streams in this process, fanned out by group (docs/api.md, GET
// /v1/groups/current/chat/live). The listener (listener.ts) hands every notification here; the hub
// tells the open streams of that group, and nothing else:
//
// - `changed` with `{}`: something on the group's timeline changed. Several notices close together
//   are one (COALESCE_MS). On opening, one is sent at once.
// - `answering` with `{"coach","on"}`: a coach's turn in the group started or ended. On opening,
//   one for each coach answering now (begun less than ANSWERING_MOST_MS ago: a server that died
//   mid-turn never says it ended).
// - `: keep` every KEEP_MS, so nothing between the phone and the server closes a quiet line.
//
// Before a group's streams are told anything, one read (store.audienceOf) gives the group's current
// members who are not deleting everything: a stream whose person is not among them is closed,
// never told. One read per group per wake, however many streams it has.
//
// A stream lasts STREAM_MOST_MS at most; a person holds PER_PERSON at most (a new one closes their
// oldest). The phone going away, the hub stopping (the server shutting down) and a failed read
// close it. Nothing here holds a name, a message or a word: only ids and coach names.

import type { Coach } from '../chat/coaches.js';
import { errorKindOf, type Logger } from '../logger.js';
import type { Notice } from './channel.js';

export const KEEP_MS = 20_000;
export const STREAM_MOST_MS = 15 * 60_000;
export const PER_PERSON = 2;
export const COALESCE_MS = 150;
/** A coach still "answering" after this long is taken to have stopped (the app does the same). */
export const ANSWERING_MOST_MS = 3 * 60_000;

/** Where a stream's text goes: the response, or a test's list. */
export type Sink = Readonly<{ write: (text: string) => void; end: () => void }>;

export type Audience = Readonly<{
  /** The group's current members whose delete-all has not begun: their person ids. */
  audienceOf: (groupId: string) => Promise<ReadonlySet<string>>;
}>;

export type HubTuning = Readonly<{
  keepMs: number;
  streamMostMs: number;
  perPerson: number;
  coalesceMs: number;
  answeringMostMs: number;
}>;

export type HubOptions = Readonly<{ store: Audience; log: Logger; now: () => number; tuning?: Partial<HubTuning> }>;

export type LiveHub = Readonly<{
  /** Opens a stream for a person in a group; the returned function closes it (the phone went away). */
  open: (who: Readonly<{ personId: string; groupId: string }>, sink: Sink) => () => void;
  /** A notification from the listener. */
  notice: (notice: Notice) => void;
  /** The listener came back after it was lost: every stream is told `changed`. */
  back: () => void;
  /** Closes every stream and stops every timer: the server is shutting down. */
  stop: () => void;
  /** Open streams (tests and the log). */
  size: () => number;
}>;

type Stream = Readonly<{ id: number; personId: string; groupId: string; sink: Sink; ends: NodeJS.Timeout }>;

type Pending = Readonly<{ changed: boolean; answering: ReadonlyMap<Coach, boolean> }>;

const NOTHING: Pending = { changed: false, answering: new Map() };

export const KEEP_TEXT = ': keep\n\n';
export const changedText = (): string => 'event: changed\ndata: {}\n\n';
export const answeringText = (coach: Coach, on: boolean): string =>
  `event: answering\ndata: ${JSON.stringify({ coach, on })}\n\n`;

/** The text a wake sends a stream: `changed` first, then each coach's state. */
function textOf(pending: Pending): string {
  const answering = [...pending.answering].map(([coach, on]) => answeringText(coach, on));
  return (pending.changed ? changedText() : '') + answering.join('');
}

/** The hub's own state, held by one hub and changed only by the functions below. */
type HubState = {
  readonly options: HubOptions;
  readonly tuning: HubTuning;
  readonly waking: Map<string, NodeJS.Timeout>; // one wake timer a group
  streams: readonly Stream[];
  pending: ReadonlyMap<string, Pending>;
  answering: ReadonlyMap<string, ReadonlyMap<Coach, number>>;
  keep: NodeJS.Timeout | null;
  stopped: boolean;
  ids: number;
};

const inGroup = (state: HubState, groupId: string): Stream[] => state.streams.filter((one) => one.groupId === groupId);

function close(state: HubState, stream: Stream): void {
  if (!state.streams.includes(stream)) return;
  state.streams = state.streams.filter((one) => one !== stream);
  clearTimeout(stream.ends);
  stream.sink.end();
  if (state.streams.length === 0 && state.keep !== null) {
    clearInterval(state.keep);
    state.keep = null;
  }
}

function keepAlive(state: HubState): void {
  if (state.keep !== null) return;
  state.keep = setInterval(() => state.streams.forEach((one) => one.sink.write(KEEP_TEXT)), state.tuning.keepMs);
  state.keep.unref();
}

function answeringNow(state: HubState, groupId: string): [Coach, boolean][] {
  const since = state.options.now() - state.tuning.answeringMostMs;
  return [...(state.answering.get(groupId) ?? new Map<Coach, number>())]
    .filter(([, at]) => at > since)
    .map(([coach]) => [coach, true]);
}

async function wake(state: HubState, groupId: string): Promise<void> {
  state.waking.delete(groupId);
  const told = state.pending.get(groupId) ?? NOTHING;
  state.pending = new Map([...state.pending].filter(([id]) => id !== groupId));
  if (inGroup(state, groupId).length === 0 || state.stopped) return;
  let audience: ReadonlySet<string>;
  try {
    audience = await state.options.store.audienceOf(groupId);
  } catch (error) {
    state.options.log.error('live.failed', { group: groupId, call: 'audience', kind: errorKindOf(error) });
    inGroup(state, groupId).forEach((one) => close(state, one)); // never told without the check; the phones poll, then open again
    return;
  }
  const text = textOf(told);
  for (const stream of inGroup(state, groupId)) {
    if (!audience.has(stream.personId)) close(state, stream);
    else if (text !== '') stream.sink.write(text);
  }
}

function schedule(state: HubState, groupId: string, change: (was: Pending) => Pending): void {
  if (state.stopped || inGroup(state, groupId).length === 0) return;
  state.pending = new Map([...state.pending, [groupId, change(state.pending.get(groupId) ?? NOTHING)]]);
  if (state.waking.has(groupId)) return;
  const timer = setTimeout(() => {
    wake(state, groupId).catch((error: unknown) =>
      state.options.log.error('live.failed', { group: groupId, kind: errorKindOf(error) }),
    );
  }, state.tuning.coalesceMs);
  timer.unref();
  state.waking.set(groupId, timer);
}

function noteAnswering(state: HubState, groupId: string, coach: Coach, on: boolean): void {
  const now = new Map(state.answering.get(groupId) ?? []);
  if (on) now.set(coach, state.options.now());
  else now.delete(coach);
  state.answering = new Map(
    [...state.answering].filter(([id]) => id !== groupId).concat(now.size > 0 ? [[groupId, now]] : []),
  );
}

function open(state: HubState, who: Readonly<{ personId: string; groupId: string }>, sink: Sink): () => void {
  if (state.stopped) {
    sink.end();
    return () => undefined;
  }
  const theirs = state.streams.filter((one) => one.personId === who.personId);
  theirs.slice(0, Math.max(0, theirs.length - state.tuning.perPerson + 1)).forEach((one) => close(state, one));
  state.ids += 1;
  const ends = setTimeout(() => close(state, stream), state.tuning.streamMostMs);
  ends.unref();
  const stream: Stream = { id: state.ids, ...who, sink, ends };
  state.streams = [...state.streams, stream];
  keepAlive(state);
  sink.write(textOf({ changed: true, answering: new Map(answeringNow(state, who.groupId)) }));
  return () => close(state, stream);
}

function notice(state: HubState, told: Notice): void {
  if (told.kind === 'answering') noteAnswering(state, told.groupId, told.coach, told.on);
  schedule(state, told.groupId, (was) =>
    told.kind === 'changed'
      ? { ...was, changed: true }
      : { ...was, answering: new Map([...was.answering, [told.coach, told.on]]) },
  );
}

function stop(state: HubState): void {
  state.stopped = true;
  state.waking.forEach((timer) => clearTimeout(timer));
  state.waking.clear();
  state.streams.forEach((one) => close(state, one));
}

export function createHub(options: HubOptions): LiveHub {
  const state: HubState = {
    options,
    tuning: {
      keepMs: KEEP_MS,
      streamMostMs: STREAM_MOST_MS,
      perPerson: PER_PERSON,
      coalesceMs: COALESCE_MS,
      answeringMostMs: ANSWERING_MOST_MS,
      ...options.tuning,
    },
    waking: new Map(),
    streams: [],
    pending: new Map(),
    answering: new Map(),
    keep: null,
    stopped: false,
    ids: 0,
  };
  return Object.freeze({
    open: (who: Readonly<{ personId: string; groupId: string }>, sink: Sink) => open(state, who, sink),
    notice: (told: Notice) => notice(state, told),
    back: () => {
      for (const groupId of new Set(state.streams.map((one) => one.groupId))) {
        schedule(state, groupId, (was) => ({ ...was, changed: true }));
      }
    },
    stop: () => stop(state),
    size: () => state.streams.length,
  });
}
