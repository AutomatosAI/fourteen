// What the iPhone leaves for the watch (docs/watch-link.md, How it is carried): the context, which is
// the whole of how things are, and the workouts, a file each. This is where it is decided what is in a
// context: `clear` alone while nobody is here, else the note, then the workout under way while it is
// the iPhone's, then the room, which is there whichever device has the workout. Nothing is sent before
// Today has been read for the person, so what the watch had stays. A context is sent when what it says
// has changed, and the same message is never made twice, so its id and its moment change only with its
// words; but for the note once a workout has left the context, which is made anew: the watch takes the
// workout away only for a note made after it began. A clear goes at once and waits for nothing. Pure
// over the desk's ports.

import { readWaiting } from '../today/outbox';
import type { Desk } from './desk';
import type { Row } from './kept';
import { makeMessage, writeMessage, type Body, type Kind, type Message } from './messages';
import { withoutAnswered } from './note';
import { roomBody, type RoomInput } from './room';
import { stateToSend } from './runs';
import { shelfRows, toSend, withSent, type HeldWorkouts } from './shelf';
import type { FileEnd } from './wire';

/** Coming to the front with a context older than this, it is said again. */
export const SAID_AGAIN_MS = 12 * 60 * 60 * 1000;

export type Sender = Readonly<{
  /** Sends what has changed: the context, then the workouts the watch does not have. */
  flush: () => Promise<void>;
  /** The app came to the front: an old context is made again. */
  front: () => Promise<void>;
  /** Another watch, or its app put on: it is told everything. */
  afresh: () => Promise<void>;
  /** The iPhone's workout as it now is, said now and left in the context. */
  sayState: () => void;
  /** The same, for a reply. */
  state: () => Message | null;
  /** The clear, handed over before anything else is done. */
  clear: () => void;
  room: (room: RoomInput | null) => void;
  held: (held: HeldWorkouts) => void;
  fileEnded: (end: FileEnd) => void;
  /** Nothing said or heard before now is known any more. */
  forget: () => void;
}>;

type Made = Readonly<{ words: string; message: Message }>;

/** Makes a message, or answers the one already made for the same words. */
function maker(desk: Desk) {
  let made: Readonly<Partial<Record<Kind, Made>>> = {};
  return {
    make: <K extends Kind>(kind: K, mark: string | null, body: Body<K>): Message => {
      const words = JSON.stringify([mark, body]);
      const before = made[kind];
      if (before?.words === words) return before.message;
      const stamp = { id: desk.deps.uuid(), mark, at: desk.deps.now() };
      const message = makeMessage(kind, stamp, body) as Message;
      made = { ...made, [kind]: { words, message } };
      return message;
    },
    /** The next of this kind is another message, though it says the same. */
    anew: (kind: Kind) => {
      made = { ...made, [kind]: undefined };
    },
    forget: () => {
      made = {};
    },
  };
}
type Maker = ReturnType<typeof maker>;

function noteOf(desk: Desk, { make }: Maker): Message | null {
  const entry = desk.person();
  const note = desk.kept.note.get();
  if (entry === null || note === null) return null;
  return make('note', entry.mark, {
    ...withoutAnswered(note.figures, readWaiting(desk.deps.store())),
    workouts: [...shelfRows(desk.kept.shelf.get().rows)],
    handled: [...entry.handled],
  });
}

function stateOf(desk: Desk, { make }: Maker): Message | null {
  const entry = desk.person();
  const state = stateToSend(desk.kept.runs.get(), desk.deps.now());
  return entry === null || state === null ? null : make('state', entry.mark, state);
}

/** The room of the workout under way, whichever device has it. */
function roomOf(desk: Desk, { make }: Maker, room: RoomInput | null): Message | null {
  const entry = desk.person();
  const state = desk.kept.runs.get().now?.state;
  if (entry === null || room === null || state === undefined) return null;
  return state.player.finishedAt === null
    ? make('room', entry.mark, roomBody(state.run, room))
    : null;
}

/** The whole of how things are, each time it is asked; null while there is nothing to say. */
function contextMaker(
  desk: Desk,
  made: Maker,
): (room: Message | null) => readonly Message[] | null {
  let hadState = false;
  return (room) => {
    const who = desk.who();
    if (who.kind === 'nobody') return [made.make('clear', who.entry?.mark ?? null, {})];
    const state = stateOf(desk, made);
    if (hadState && state === null) made.anew('note');
    hadState = state !== null;
    const note = noteOf(desk, made);
    return note === null ? null : [note, state, room].filter((each) => each !== null);
  };
}

/** Runs one at a time; asked for again while one runs, it runs once more. */
function oneAtATime(run: () => Promise<void>): () => Promise<void> {
  let running: Promise<void> | null = null;
  let again = false;
  const all = async () => {
    do {
      again = false;
      await run();
    } while (again);
  };
  return () => {
    again = true;
    running ??= all().finally(() => {
      running = null;
    });
    return running;
  };
}

const idOf = (uri: string) =>
  uri
    .split('/')
    .pop()
    ?.replace(/\.json$/, '') ?? '';

function textOfRow(row: Row, mark: string, at: number): string | null {
  const body = JSON.parse(row.text) as Body<'workout'>;
  return writeMessage(makeMessage('workout', { id: row.id, mark, at }, body), 'phone');
}

/** One workout written to a file of its own name and handed over; noted as sent before it goes. */
async function sendRow({ deps, kept, person }: Desk, row: Row, mark: string): Promise<void> {
  const at = deps.now();
  const text = textOfRow(row, mark, at);
  const uri = text === null ? null : deps.files.write(row.id, text);
  if (uri === null) return;
  kept.shelf.set(withSent(kept.shelf.get(), row.id, at));
  if (await deps.port.sendFile(uri)) return;
  deps.files.drop(row.id);
  if (person()?.mark === mark) kept.shelf.set(withSent(kept.shelf.get(), row.id, null));
}

async function sendRows(desk: Desk, held: () => HeldWorkouts | null): Promise<void> {
  const mark = desk.person()?.mark;
  if (mark === undefined || desk.kept.note.get() === null) return;
  const going = (await desk.deps.port.filesGoing()).map(idOf);
  const { rows } = desk.kept.shelf.get();
  for (const row of toSend(rows, held(), going, desk.deps.now())) {
    // the person may have left while the last was handed over: nothing more of theirs goes
    if (desk.person()?.mark !== mark) return;
    await sendRow(desk, row, mark);
  }
}

/** The room as last handed in, said each time it is another. */
function roomSayer(desk: Desk, made: Maker) {
  let room: RoomInput | null = null;
  let told: string | null = null;
  return {
    message: () => roomOf(desk, made, room),
    set: (next: RoomInput | null) => {
      room = next;
      const message = roomOf(desk, made, room);
      if (message !== null && message.id !== told) void desk.deps.port.tell(message);
      told = message?.id ?? null;
    },
  };
}

/** Its file goes, and it is sent again if it was lost. */
function fileEnded({ deps, kept, person }: Desk, { uri, arrived }: FileEnd): void {
  const id = idOf(uri);
  deps.files.drop(id);
  if (person() === null) return;
  kept.shelf.set(withSent(kept.shelf.get(), id, arrived ? deps.now() : null));
}

/** The context, put each time what it says has changed. */
function contextPutter(desk: Desk, messages: () => readonly Message[] | null) {
  let sent: Readonly<{ ids: string; at: number }> | null = null;
  return {
    put: async (): Promise<boolean> => {
      const now = messages();
      if (now === null) return false;
      const ids = now.map((message) => message.id).join();
      if (sent?.ids === ids) return true;
      // noted before it is taken: a clear may be handed over while this one is still on its way
      const said = { ids, at: desk.deps.now() };
      sent = said;
      const taken = await desk.deps.port.putContext(now);
      if (!taken && sent === said) sent = null;
      return taken;
    },
    isOld: () => sent !== null && desk.deps.now() - sent.at > SAID_AGAIN_MS,
    forget: () => {
      sent = null;
    },
  };
}

export function createSender(desk: Desk): Sender {
  const { port } = desk.deps;
  const made = maker(desk);
  const room = roomSayer(desk, made);
  const contextOf = contextMaker(desk, made);
  const context = contextPutter(desk, () => contextOf(room.message()));
  let held: HeldWorkouts | null = null;

  const flush = oneAtATime(async () => {
    if (!port.works() || !(await port.ready())) return;
    if (await context.put()) await sendRows(desk, () => held);
  });
  const afresh = () => {
    made.forget();
    context.forget();
    return flush();
  };

  return Object.freeze({
    flush,
    afresh,
    front: () => (context.isOld() ? afresh() : flush()),
    state: () => stateOf(desk, made),
    sayState: () => {
      const state = stateOf(desk, made);
      if (state !== null) void port.tell(state);
      void flush();
    },
    clear: () => {
      if (port.works()) void context.put();
    },
    room: (next: RoomInput | null) => {
      room.set(next);
      void flush();
    },
    held: (next: HeldWorkouts) => {
      held = next;
      void flush();
    },
    fileEnded: (end: FileEnd) => fileEnded(desk, end),
    forget: () => {
      made.forget();
      context.forget();
      room.set(null);
      held = null;
    },
  });
}
