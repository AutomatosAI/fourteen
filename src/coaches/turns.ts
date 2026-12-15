// The private turns in flight, one coach at a time, apart from any screen: a reply keeps streaming
// when the person leaves the thread, and the pint button (src/pint) starts one from Today that the
// thread then shows. For each coach: the reply streaming now (reply.ts), what this launch shows but
// never keeps (a reply held back, the safety card, the pint button's quick replies), and the turn's
// end written into the thread the phone keeps (thread.ts). A text is screened before it is sent
// (checkBeforeSend): a hit sends nothing, shows the card, and the text stays in the box. A refusal
// before the stream is answered to the caller, and the text stays in the box too. Work that ends
// after the person left (src/session/generation.ts) writes nothing. A picture to Chef (US-209) is
// uploaded only once the words have passed the screen, then named on the turn and kept (by its id)
// on the person's message. Pure over its ports
// (use-thread.ts wires the app's store and client).

import type { StreamingResponse } from '../api/transport-types';
import type { KeptStore } from '../lib/kept';
import { memoryStore, type MemoryStore } from '../lib/memory-store';
import { checkBeforeSend, type SendTopic } from '../safety/gate';
import type { Live } from '../session/generation';
import { COACHES, type Coach } from './coaches';
import type { PhotoRef } from '../photos/schemas';
import { applyFrame, STARTING, type Reply } from './reply';
import { readCoachStream } from './stream';
import { appendThread, entryOfReply, type ThreadEntry } from './thread';

/** What this launch shows in a thread and never keeps. */
export type Passing =
  | Readonly<{ kind: 'held'; at: string }>
  | Readonly<{ kind: 'safety'; topic: SendTopic; at: string }>;

export type CoachTurn = Readonly<{
  /** The reply streaming now; null when none is. */
  reply: Reply | null;
  passing: readonly Passing[];
  /** The pint button's quick replies show under its first reply until the person sends. */
  quickReplies: boolean;
  /** Bumped whenever the kept thread changes, so a screen reads it again. */
  version: number;
}>;

const IDLE: CoachTurn = Object.freeze({
  reply: null,
  passing: [],
  quickReplies: false,
  version: 0,
});

/** How a send ended: sent (the box clears), screened out, refused, or already running. */
export type SendResult =
  | Readonly<{ kind: 'sent' }>
  | Readonly<{ kind: 'screened'; topic: SendTopic }>
  | Readonly<{ kind: 'refused'; error: unknown }>
  | Readonly<{ kind: 'busy' }>;

export type TurnDeps = Readonly<{
  store: KeptStore;
  now: () => Date;
}>;

export type StartTurn = Readonly<{
  coach: Coach;
  personId: string;
  /** Opens the stream: a private turn (naming its picture's id, if any) or a pint press. */
  open: (photoId?: string) => Promise<StreamingResponse>;
  /** What the thread keeps once the stream has opened: the person's message, or the pint line. */
  opening: ThreadEntry;
  /** A pint press: its first reply gets the quick replies. */
  pint?: boolean;
  live: Live;
}>;

type AllTurns = Readonly<Record<Coach, CoachTurn>>;
type Store = MemoryStore<AllTurns>;

const allIdle = (): AllTurns =>
  Object.fromEntries(COACHES.map((coach) => [coach, IDLE])) as Record<Coach, CoachTurn>;

/** Changes one coach's turn and tells every screen. */
function change(store: Store, coach: Coach, step: (turn: CoachTurn) => CoachTurn): void {
  store.update((all) => ({ ...all, [coach]: step(all[coach]) }));
}

/** Writes entries into the kept thread and bumps its version, so screens read it again. */
function keep(store: Store, deps: TurnDeps, start: StartTurn, entries: readonly ThreadEntry[]) {
  appendThread(deps.store, start.personId, start.coach, entries);
  change(store, start.coach, (turn) => ({ ...turn, version: turn.version + 1 }));
}

/** A reply that closed: kept when it may be, else a held line this launch shows. */
function finish(store: Store, deps: TurnDeps, start: StartTurn, reply: Reply): void {
  const at = deps.now().toISOString();
  const entry = entryOfReply(reply, at);
  if (entry !== null) keep(store, deps, start, [entry]);
  const held: readonly Passing[] = entry === null ? [{ kind: 'held', at }] : [];
  change(store, start.coach, (turn) => ({
    ...turn,
    reply: null,
    passing: [...turn.passing, ...held],
    quickReplies: start.pint === true && entry !== null,
  }));
}

/** Opens one turn and reads it on; 'sent' once it streams (whatever its end), else why not. */
async function startTurn(store: Store, deps: TurnDeps, input: StartTurn): Promise<SendResult> {
  if (store.get()[input.coach].reply !== null) return { kind: 'busy' };
  change(store, input.coach, (turn) => ({ ...turn, reply: STARTING, quickReplies: false }));
  let response: StreamingResponse;
  try {
    response = await input.open();
  } catch (error) {
    change(store, input.coach, (turn) => ({ ...turn, reply: null }));
    return { kind: 'refused', error };
  }
  if (!input.live()) return { kind: 'sent' };
  keep(store, deps, input, [input.opening]);
  let reply = STARTING;
  void readCoachStream(response, (frame) => {
    if (!input.live()) return;
    reply = applyFrame(reply, frame);
    if (reply.state === 'streaming') change(store, input.coach, (turn) => ({ ...turn, reply }));
    else finish(store, deps, input, reply);
  });
  return { kind: 'sent' };
}

/** A message to send: its words, and the picture's upload when one goes (Chef, US-209). */
export type SendInput = Omit<StartTurn, 'opening' | 'pint'> &
  Readonly<{ text: string; photo?: () => Promise<PhotoRef> }>;

export function createTurns(deps: TurnDeps) {
  const store = memoryStore<AllTurns>(allIdle());
  const stamp = () => deps.now().toISOString();

  /** The person's own message: screened first, its picture uploaded, then sent as a private turn. */
  async function send(input: SendInput): Promise<SendResult> {
    const check = checkBeforeSend(input.text);
    if (!check.ok) {
      const card: Passing = { kind: 'safety', topic: check.topic, at: stamp() };
      change(store, input.coach, (turn) => ({ ...turn, passing: [...turn.passing, card] }));
      return { kind: 'screened', topic: check.topic };
    }
    if (store.get()[input.coach].reply !== null) return { kind: 'busy' };
    let photo: PhotoRef | undefined;
    try {
      photo = input.photo === undefined ? undefined : await input.photo();
    } catch (error) {
      return { kind: 'refused', error };
    }
    const text = input.text.trim();
    const opening: ThreadEntry =
      photo === undefined
        ? { kind: 'person', text, at: stamp() }
        : { kind: 'person', text, at: stamp(), photo };
    return startTurn(store, deps, { ...input, open: () => input.open(photo?.id), opening });
  }

  /** The pint button's press: the fixed line, then Auto's reply with the quick replies. */
  function pint(input: Omit<StartTurn, 'opening' | 'pint' | 'coach'>): Promise<SendResult> {
    const opening: ThreadEntry = { kind: 'tapped', at: stamp() };
    return startTurn(store, deps, { ...input, coach: 'auto', opening, pint: true });
  }

  return Object.freeze({
    turn: (coach: Coach): CoachTurn => store.get()[coach],
    subscribe: store.subscribe,
    send,
    pint,
    /** Everything this launch showed and did not keep goes (a new person, after a leave). */
    forget: () => store.update(allIdle),
  });
}

export type Turns = ReturnType<typeof createTurns>;
