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

export function createHub(options: HubOptions): LiveHub {
  const tuning: HubTuning = {
    keepMs: KEEP_MS,
    streamMostMs: STREAM_MOST_MS,
    perPerson: PER_PERSON,
    coalesceMs: COALESCE_MS,
    answeringMostMs: ANSWERING_MOST_MS,
    ...options.tuning,
  };
  let streams: readonly Stream[] = [];
  let pending: ReadonlyMap<string, Pending> = new Map();
  let answering: ReadonlyMap<string, ReadonlyMap<Coach, number>> = new Map();
  const waking = new Map<string, NodeJS.Timeout>(); // owned here: one wake timer a group
  let keep: NodeJS.Timeout | null = null;
  let stopped = false;
  let ids = 0;

  const inGroup = (groupId: string): Stream[] => streams.filter((one) => one.groupId === groupId);

  function close(stream: Stream): void {
    if (!streams.includes(stream)) return;
    streams = streams.filter((one) => one !== stream);
    clearTimeout(stream.ends);
    stream.sink.end();
    if (streams.length === 0 && keep !== null) {
      clearInterval(keep);
      keep = null;
    }
  }

  function keepAlive(): void {
    if (keep !== null) return;
    keep = setInterval(() => streams.forEach((one) => one.sink.write(KEEP_TEXT)), tuning.keepMs);
    keep.unref();
  }

  function answeringNow(groupId: string): [Coach, boolean][] {
    const since = options.now() - tuning.answeringMostMs;
    return [...(answering.get(groupId) ?? new Map<Coach, number>())].filter(([, at]) => at > since).map(([coach]) => [coach, true]);
  }

  async function wake(groupId: string): Promise<void> {
    waking.delete(groupId);
    const told = pending.get(groupId) ?? NOTHING;
    pending = new Map([...pending].filter(([id]) => id !== groupId));
    if (inGroup(groupId).length === 0 || stopped) return;
    let audience: ReadonlySet<string>;
    try {
      audience = await options.store.audienceOf(groupId);
    } catch (error) {
      options.log.error('live.failed', { group: groupId, call: 'audience', kind: errorKindOf(error) });
      inGroup(groupId).forEach(close); // never told without the check; the phones poll, then open again
      return;
    }
    const text = textOf(told);
    for (const stream of inGroup(groupId)) {
      if (!audience.has(stream.personId)) close(stream);
      else if (text !== '') stream.sink.write(text);
    }
  }

  function schedule(groupId: string, change: (was: Pending) => Pending): void {
    if (stopped || inGroup(groupId).length === 0) return;
    pending = new Map([...pending, [groupId, change(pending.get(groupId) ?? NOTHING)]]);
    if (waking.has(groupId)) return;
    const timer = setTimeout(() => {
      wake(groupId).catch((error: unknown) => options.log.error('live.failed', { group: groupId, kind: errorKindOf(error) }));
    }, tuning.coalesceMs);
    timer.unref();
    waking.set(groupId, timer);
  }

  function noteAnswering(groupId: string, coach: Coach, on: boolean): void {
    const now = new Map(answering.get(groupId) ?? []);
    if (on) now.set(coach, options.now());
    else now.delete(coach);
    answering = new Map([...answering].filter(([id]) => id !== groupId).concat(now.size > 0 ? [[groupId, now]] : []));
  }

  function open(who: Readonly<{ personId: string; groupId: string }>, sink: Sink): () => void {
    if (stopped) {
      sink.end();
      return () => undefined;
    }
    const theirs = streams.filter((one) => one.personId === who.personId);
    theirs.slice(0, Math.max(0, theirs.length - tuning.perPerson + 1)).forEach(close);
    ids += 1;
    const ends = setTimeout(() => close(stream), tuning.streamMostMs);
    ends.unref();
    const stream: Stream = { id: ids, ...who, sink, ends };
    streams = [...streams, stream];
    keepAlive();
    sink.write(textOf({ changed: true, answering: new Map(answeringNow(who.groupId)) }));
    return () => close(stream);
  }

  return Object.freeze({
    open,
    notice: (notice: Notice) => {
      if (notice.kind === 'answering') noteAnswering(notice.groupId, notice.coach, notice.on);
      schedule(notice.groupId, (was) =>
        notice.kind === 'changed'
          ? { ...was, changed: true }
          : { ...was, answering: new Map([...was.answering, [notice.coach, notice.on]]) },
      );
    },
    back: () => {
      for (const groupId of new Set(streams.map((one) => one.groupId))) schedule(groupId, (was) => ({ ...was, changed: true }));
    },
    stop: () => {
      stopped = true;
      waking.forEach((timer) => clearTimeout(timer));
      waking.clear();
      streams.forEach(close);
    },
    size: () => streams.length,
  });
}
