// The iPhone's side of the link to the Apple Watch (PRD-009 US-909; docs/watch-link.md), put together:
// what is sent (send.ts), the facts and Asks that come (facts.ts, asks.ts), which device has the workout
// (runs.ts), and every way of clearing. The app hands it what it knows (use-watch-link.ts) and what it
// wants done; nothing else in the app reads or writes a message. Every clear is here: signing out,
// leaving the last group and deleting everything send `clear` with no mark and forget whose watch it
// was; a session that ended by itself sends it with the mark, and keeps the mark, the facts handled and
// the print for when the same person is back. Pure over its ports: app-link.ts wires the phone's.

import type { Book, By } from '../book/schemas';
import { memoryStore, type MemoryStore } from '../lib/memory-store';
import { liveNow } from '../session/generation';
import type { Player } from '../workouts/player';
import { isDraft, noteBegun, writerOf } from '../workouts/voice/writer';
import { createAsks, type Asks, type Press } from './asks';
import { createDesk, type Desk, type LinkDeps } from './desk';
import { takeFacts } from './facts';
import { forgetWork, type NoteEntry } from './kept';
import { entryFor } from './marks';
import { makeMessage, type Body, type Message, type MessageOf, type Read } from './messages';
import { admit } from './messages-rules';
import type { Asked, Reply } from './port';
import type { RoomInput } from './room';
import {
  begun,
  carriedOn,
  isCarriedOn,
  nextShown,
  unnamed,
  withHeard,
  withoutWatchs,
  withPlayer,
  withWriter,
} from './runs';
import { createSender, type Sender } from './send';
import { doneThing, isDraftHeld, shelved, textOf, type Thing } from './shelf';
import { NOTHING, NOTHING_GOING, seenIn, type WatchView } from './view';

/** How a session was left: by the person, with everything; or it ended by itself. */
export type HowLeft = 'left' | 'ended';

export type ShelfInput = Readonly<{
  next: Thing | null;
  book: readonly Thing[];
  /** To tell whether a workout done is one of the person's own; undefined until it has been read. */
  mine: Book | undefined;
}>;

export type WatchLink = Readonly<{
  /** Listens, and reads what waited while the app was closed. Once, at the app's entry. */
  start: () => void;
  /** Somebody is signed in, and in a group. */
  person: (personId: string) => Promise<void>;
  /** Nobody is signed in on this phone. */
  signedOut: () => void;
  /** The person is in no group any more. */
  noGroup: () => void;
  /** The leave (src/session/leave.ts), once the phone's own copy is gone. */
  leave: (how: HowLeft) => void;
  note: (note: NoteEntry) => void;
  shelve: (shelf: ShelfInput) => void;
  /** The iPhone's own player, each time it is another. */
  player: (player: Player | null) => void;
  room: (room: RoomInput | null) => void;
  setPress: (press: Press | null) => void;
  front: () => void;
  /** Something the note is made from has changed on this phone. */
  refresh: () => void;
  /** An action on the watch's workout, asked of it now or refused now. */
  ask: (act: Readonly<{ action: Body<'act'>['action']; step: number | null }>) => Promise<Asked>;
  /** Takes the watch's workout over; false while the watch is near, or when it has none. */
  carryOnHere: () => Promise<boolean>;
  /** Whether the finish on screen is one the watch saved to Apple Health. */
  savedByWatch: (player: Player) => boolean;
  view: MemoryStore<WatchView>;
}>;

type Given = Readonly<{ note: NoteEntry | null; shelf: ShelfInput | null }>;
const NOTHING_GIVEN: Given = Object.freeze({ note: null, shelf: null });

type Core = Readonly<{
  desk: Desk;
  sender: Sender;
  view: MemoryStore<WatchView>;
  /** What the app last handed in: it may come before the person's mark is there to send it under. */
  given: MemoryStore<Given>;
}>;

/** The watch's workout as the screens are to have it, whenever what is kept of it changes. */
function show({ desk, view }: Core): void {
  const seen = seenIn(desk.kept.runs.get(), desk.deps.now());
  view.update((was) => ({ ...was, ...seen, gaveWay: was.gaveWay && seen.workout !== null }));
}

async function look({ desk, view }: Core): Promise<void> {
  const [ready, near] = await Promise.all([desk.deps.port.ready(), desk.deps.port.near()]);
  view.update((was) => ({ ...was, ready, near }));
}

/** Keeps what the app handed in for the person here now, so the watch can be told of it. */
function keepGiven({ desk, given }: Core): void {
  const { note, shelf } = given.get();
  if (desk.person() === null) return;
  const { kept, deps } = desk;
  if (note !== null) kept.note.set(note);
  if (shelf !== null) kept.shelf.set(shelved(kept.shelf.get(), shelf, deps.uuid));
}

/** The workout just done is the one offered again, if it may cross. */
function rememberDone(core: Core, player: Player): void {
  const { deps, kept } = core.desk;
  const { shelf } = kept;
  const draft = isDraft(deps.store(), player) || isDraftHeld(shelf.get(), player);
  const thing = doneThing(player, { book: core.given.get().shelf?.mine, draft });
  const last = thing === null ? null : textOf(thing);
  if (last === null) return;
  shelf.set({ ...shelf.get(), last });
  keepGiven(core);
}

/** The next of the watch's finishes goes on screen, once the iPhone has none of its own there. */
function showFinish({ desk }: Core): void {
  const { deps, kept } = desk;
  if (deps.player.read() !== null) return;
  const { runs, finish } = nextShown(kept.runs.get(), deps.now());
  if (finish === null || !deps.player.put(finish.player)) return;
  kept.runs.set(runs);
}

function finished(core: Core, { body: { player } }: MessageOf<'finished'>): void {
  const { deps, kept } = core.desk;
  const id = player.programme?.id;
  const followed =
    id !== undefined &&
    kept.shelf.get().rows.some((row) => (JSON.parse(row.text) as Thing).programme?.id === id);
  deps.player.keepResults(player, followed);
  rememberDone(core, player);
  showFinish(core);
  show(core);
}

/** Whose words the iPhone's workout is, as far as it can tell now. */
const writerNow = ({ deps }: Desk, player: Player | null): By =>
  player === null
    ? null
    : writerOf(player, {
        room: deps.roomBy(player),
        draft: isDraft(deps.store(), player),
        bookBy: deps.bookBy,
      });

/** A workout begun here: the watch app is opened, and waited for by nobody. */
function openWatch({ deps, kept }: Desk): void {
  const player = begun(kept.runs.get());
  if (player !== null) void deps.startWatch(player.type, deps.port.ready);
}

/** The app says that its player is another. What a workout begins as is noted with or without a watch,
 * because the voice on this device says whose words it is as well. */
function toldPlayer(core: Core, player: Player | null): void {
  const { deps, kept } = core.desk;
  if (player !== null && !isCarriedOn(kept.runs.get(), player)) {
    noteBegun(deps.store(), player, deps.roomBy(player) !== undefined);
  }
  playerIs(core, player, true);
}

/** `byPerson`: the app says so as it happens, and not what was found when they signed in. */
function playerIs(core: Core, player: Player | null, byPerson = false): void {
  const { desk, sender } = core;
  if (desk.person() === null) return;
  const before = desk.kept.runs.get();
  const { runs, say } = withPlayer(before, player, writerNow(desk, player), desk.deps.uuid);
  if (runs !== before) desk.kept.runs.set(runs);
  if (player === null) showFinish(core);
  if (say === 'nothing') return;
  if (byPerson) openWatch(desk);
  if (player?.finishedAt) rememberDone(core, player);
  show(core);
  if (say === 'context') void sender.flush();
  else sender.sayState();
}

/** Something was read that may say whose words the iPhone's workout is: then its state goes again. */
function learnWriter(core: Core): void {
  const { desk, sender } = core;
  if (desk.person() === null) return;
  const before = desk.kept.runs.get();
  const { runs, say } = withWriter(before, writerNow(desk, unnamed(before)));
  if (say === 'nothing') return;
  desk.kept.runs.set(runs);
  show(core);
  sender.sayState();
}

function heardState(core: Core, message: MessageOf<'state'>): void {
  const { desk, sender, view } = core;
  const mark = desk.person()?.mark ?? null;
  if (mark === null || admit(message, { mark, seen: [] }) !== 'take') return;
  const before = desk.kept.runs.get();
  const { runs, came, gaveWay } = withHeard(before, message.body);
  if (came === 'back') {
    sender.sayState();
    return;
  }
  if (came === 'nothing') return;
  desk.kept.runs.set(runs);
  show(core);
  if (gaveWay !== null) {
    desk.deps.player.putAway(gaveWay);
    // the same workout carried on from the watch took no other's place
    const isOther = before.now?.state.run !== message.body.run;
    view.update((was) => ({ ...was, gaveWay: isOther }));
  }
  void sender.flush();
}

/** The whole of how things are on the watch: what it holds, and its workout or that it has none. */
function heardContext(core: Core, reads: readonly Read[]): void {
  const { desk, sender } = core;
  const mark = desk.person()?.mark ?? null;
  const ours = reads.flatMap((read) => (read.message?.mark === mark ? [read.message] : []));
  if (mark === null || ours.length === 0) return;
  for (const message of ours) {
    if (message.kind === 'held') sender.held({ ids: message.body.workouts, at: message.at });
    if (message.kind === 'state') heardState(core, message);
  }
  const hasState = reads.some((read) => (read.message ?? read.dropped)?.kind === 'state');
  if (hasState) return;
  const before = desk.kept.runs.get();
  const after = withoutWatchs(before);
  if (after !== before) desk.kept.runs.set(after);
  show(core);
}

function heardMessage(core: Core, asks: Asks, read: Read, reply: Reply): void {
  const message = read.message;
  if (message === undefined) return asks.unread(reply);
  if (message.kind === 'act' || message.kind === 'pint') return asks.take(message, reply);
  if (message.kind === 'state') heardState(core, message);
  reply([]);
}

function heardFacts(core: Core, reads: readonly Read[]): void {
  const messages = reads.flatMap((read) => (read.message === undefined ? [] : [read.message]));
  const onFinish = (fact: MessageOf<'finished'>) => finished(core, fact);
  if (takeFacts(core.desk, messages, { onFinish })) void core.sender.flush();
}

/** Somebody is here: theirs again, or everything of the last person's goes and they have a new mark. */
async function personIs(core: Core, personId: string): Promise<void> {
  const { desk, sender } = core;
  const { kept, deps } = desk;
  if (!deps.port.works()) return;
  const [who, live] = [desk.who(), liveNow()];
  const before = who.kind === 'unknown' ? null : who.entry;
  const entry = await entryFor(before, personId, deps);
  const since = desk.who();
  // they left while the print was made; or a fact was handled then, and the entry is another
  if (!live() || (since !== who && since.kind === 'nobody')) return;
  if (since !== who) return personIs(core, personId);
  if (entry.mark !== before?.mark) {
    forgetWork(kept);
    sender.forget();
    deps.files.dropAll();
    // what was handed in while another person was here was theirs
    if (who.kind === 'person') core.given.update(() => NOTHING_GIVEN);
  }
  desk.here(entry);
  keepGiven(core);
  playerIs(core, deps.player.read());
  show(core);
  void look(core);
  await sender.flush();
}

/** Nobody is here, and the watch is told before anything else is done. */
function nobodyIs(core: Core, how: HowLeft): void {
  const { desk, sender, view, given } = core;
  if (!desk.deps.port.works()) return;
  const who = desk.who();
  const entry = who.kind === 'unknown' ? null : who.entry;
  desk.nobody(how === 'ended' && desk.deps.keepAfterEnded ? entry : null);
  sender.forget();
  sender.clear();
  forgetWork(desk.kept);
  desk.deps.files.dropAll();
  given.update(() => NOTHING_GIVEN);
  view.update((was) => ({ ...was, ...NOTHING_GOING }));
}

function give(core: Core, next: Partial<Given>): void {
  if (!core.desk.deps.port.works()) return;
  core.given.update((was) => ({ ...was, ...next }));
  keepGiven(core);
  void core.sender.flush();
}

async function askWatch(core: Core, act: Omit<Body<'act'>, 'run'>): Promise<Asked> {
  const { desk, view } = core;
  const mark = desk.person()?.mark;
  const run = view.get().workout?.run;
  if (mark === undefined || run === undefined) return { kind: 'away' };
  const stamp = { id: desk.deps.uuid(), mark, at: desk.deps.now() };
  const asked = await desk.deps.port.ask(makeMessage('act', stamp, { run, ...act }) as Message);
  if (asked.kind === 'answer' && asked.state !== null) heardState(core, asked.state);
  return asked;
}

async function carryOnHere(core: Core): Promise<boolean> {
  const { desk, sender } = core;
  if (desk.person() === null || (await desk.deps.port.near()) || desk.person() === null)
    return false;
  const on = carriedOn(desk.kept.runs.get(), desk.deps.now());
  if (on === null || !desk.kept.runs.set(on.runs)) return false;
  desk.deps.player.put(on.player);
  show(core);
  sender.sayState();
  return true;
}

/** What the watch last said of itself: it may have been said while the app was closed. */
async function hearContext(core: Core): Promise<void> {
  const reads = await core.desk.deps.port.contextHeard();
  if (reads.length > 0) heardContext(core, reads);
}

function start(core: Core, asks: Asks): void {
  const { desk, sender } = core;
  const { port } = desk.deps;
  if (!port.works()) return;
  port.listen({
    context: (reads) => heardContext(core, reads),
    message: (read, reply) => heardMessage(core, asks, read, reply),
    facts: (reads) => heardFacts(core, reads),
    file: sender.fileEnded,
    changed: (what) => {
      void look(core);
      if (what !== 'watch') return;
      void hearContext(core);
      void sender.afresh();
    },
  });
  void hearContext(core);
  void look(core);
}

export function createWatchLink(deps: LinkDeps): WatchLink {
  const desk = createDesk(deps);
  const sender = createSender(desk);
  const core: Core = {
    desk,
    sender,
    view: memoryStore(NOTHING),
    given: memoryStore(NOTHING_GIVEN),
  };
  const asks = createAsks(desk, {
    acted: () => {
      playerIs(core, deps.player.read());
      return sender.state();
    },
  });
  const { kept } = desk;
  // the watch's workout as it was last known, before a screen may ask: a room told that there is none is
  // told for good that the person stopped
  if (deps.port.works() && desk.person() !== null) show(core);
  return Object.freeze({
    start: () => start(core, asks),
    person: (personId: string) => personIs(core, personId),
    // Clerk says so before the leave has run, and at a launch with no leave at all: the figures go and
    // the mark stays, until the leave says that the person chose to go
    signedOut: () => nobodyIs(core, 'ended'),
    noGroup: () => nobodyIs(core, 'left'),
    leave: (how: HowLeft) => nobodyIs(core, how),
    note: (note: NoteEntry) => give(core, { note }),
    shelve: (shelf: ShelfInput) => {
      give(core, { shelf });
      learnWriter(core);
    },
    player: (player: Player | null) => toldPlayer(core, player),
    room: (room: RoomInput | null) => {
      learnWriter(core);
      sender.room(room);
    },
    setPress: asks.setPress,
    front: () => {
      void look(core);
      void sender.front();
    },
    refresh: () => void sender.flush(),
    ask: (act: Omit<Body<'act'>, 'run'>) => askWatch(core, act),
    carryOnHere: () => carryOnHere(core),
    savedByWatch: (player: Player) => {
      const { shown } = kept.runs.get();
      return shown?.startedAt === player.startedAt && shown.saved;
    },
    view: core.view,
  });
}
