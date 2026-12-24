// The one way in and out of the iPhone's side of the link (PRD-009 US-909; docs/watch-link.md). Above
// here everything is a typed message; below it, everything is a dictionary (wire.ts). A message goes
// out only through writeMessage, which keeps the fields named and nothing else, and comes in only
// through readMessage. One that does not fit, from another version, too large or unknown, is dropped,
// and only its kind is ever logged: never its mark, and never a word of it. An Ask is sent once, now,
// or refused: nothing here keeps one, and nothing here sends one again.

import { logger } from '../lib/logger';
import {
  nameOf,
  pack,
  readMessage,
  unpack,
  writeMessage,
  type Body,
  type Message,
  type MessageOf,
  type Read,
} from './messages';
import { ASK_WAIT_MS } from './messages-rules';
import type { Changed, FileEnd, Wire } from './wire';

export type Result = Body<'answer'>['result'];

/**
 * What came of an Ask: the watch's answer (and the workout as it then was); `away`, so nothing was
 * done; or `silent`, no answer came, so it is not known.
 */
export type Asked =
  | Readonly<{ kind: 'answer'; result: Result; state: MessageOf<'state'> | null }>
  | Readonly<{ kind: 'away' }>
  | Readonly<{ kind: 'silent' }>;

export type Reply = (messages: readonly Message[]) => void;

export type Heard = Readonly<{
  /** The whole of how things are on the watch. */
  context: (reads: readonly Read[]) => void;
  /** One message; `reply` answers it, or does nothing when no answer was asked for. */
  message: (read: Read, reply: Reply) => void;
  facts: (reads: readonly Read[]) => void;
  file: (end: FileEnd) => void;
  changed: (what: Changed) => void;
}>;

export type WatchPort = Readonly<{
  works: () => boolean;
  ready: () => Promise<boolean>;
  near: () => Promise<boolean>;
  /** False when it was not taken. */
  putContext: (messages: readonly Message[]) => Promise<boolean>;
  contextHeard: () => Promise<readonly Read[]>;
  /** Said now if the watch can hear it; else its context says it later. */
  tell: (message: Message) => Promise<void>;
  ask: (message: Message) => Promise<Asked>;
  sendFile: (uri: string) => Promise<boolean>;
  filesGoing: () => Promise<readonly string[]>;
  listen: (heard: Heard) => void;
}>;

const classOf = (error: unknown) => (error instanceof Error ? error.name : typeof error);
const AWAY: Asked = Object.freeze({ kind: 'away' });
const SILENT: Asked = Object.freeze({ kind: 'silent' });

/** The texts to send; null when one of them would be dropped, so that none goes without it. */
function textsOf(messages: readonly Message[]): readonly string[] | null {
  const texts = messages.map((message) => {
    const text = writeMessage(message, 'phone');
    if (text === null) logger.warn('[watch] not sent, it does not fit', nameOf(message));
    return text;
  });
  return texts.some((text) => text === null) ? null : (texts as readonly string[]);
}

function noted(read: Read): Read {
  if (read.dropped !== undefined) logger.warn('[watch] dropped', nameOf(read.dropped));
  return read;
}

const readAll = (payload: unknown): readonly Read[] =>
  unpack(payload).map((text) => noted(readMessage(text, 'watch')));

/** A message with nothing in it that is ours still reads as one, so an Ask in it is answered. */
const readOne = (payload: unknown): Read =>
  readAll(payload)[0] ?? noted(readMessage(undefined, 'watch'));

/** False, and logged by its class, when it fails: no failure here stops the app. */
async function tried(what: string, run: () => Promise<unknown>): Promise<boolean> {
  try {
    await run();
    return true;
  } catch (error) {
    logger.warn(`[watch] ${what}`, classOf(error));
    return false;
  }
}

async function askedNear(wire: Wire): Promise<boolean> {
  try {
    return await wire.near();
  } catch {
    return false;
  }
}

function answerOf(payload: unknown): Asked {
  const [answer, state] = readAll(payload).map((read) => read.message);
  const result = answer?.kind === 'answer' ? answer.body.result : 'unread';
  return { kind: 'answer', result, state: state?.kind === 'state' ? state : null };
}

/** The reply, or nothing once it has been waited for long enough. */
function inTime(reply: Promise<Asked>): Promise<Asked> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<Asked>((done) => {
    timer = setTimeout(() => done(SILENT), ASK_WAIT_MS);
  });
  return Promise.race([reply, late]).finally(() => clearTimeout(timer));
}

async function ask(wire: Wire, message: Message): Promise<Asked> {
  const texts = textsOf([message]);
  if (texts === null || !(await askedNear(wire))) return AWAY;
  const reply = wire.send(pack(texts)).then(answerOf, async (error: unknown) => {
    logger.warn('[watch] an ask had no answer', nameOf(message), classOf(error));
    return (await askedNear(wire)) ? SILENT : AWAY;
  });
  return inTime(reply);
}

function replyWith(reply: ((payload: ReturnType<typeof pack>) => void) | null): Reply {
  return (messages) => {
    if (reply === null) return;
    try {
      reply(pack(textsOf(messages) ?? []));
    } catch (error) {
      logger.warn('[watch] a reply was not sent', classOf(error));
    }
  };
}

function listen(wire: Wire, heard: Heard): void {
  wire.listen({
    context: (payload) => heard.context(readAll(payload)),
    message: (payload, reply) => heard.message(readOne(payload), replyWith(reply)),
    facts: (payloads) => heard.facts(payloads.flatMap(readAll)),
    file: heard.file,
    changed: heard.changed,
  });
}

async function tell(wire: Wire, message: Message): Promise<void> {
  const texts = textsOf([message]);
  if (texts === null || !(await askedNear(wire))) return;
  await tried('a message was not heard', () => wire.send(pack(texts)));
}

async function contextHeard(wire: Wire): Promise<readonly Read[]> {
  try {
    return readAll(await wire.contextHeard());
  } catch (error) {
    logger.warn('[watch] the watch’s context was not read', classOf(error));
    return [];
  }
}

export function createPort(wire: Wire): WatchPort {
  const list = async (run: () => Promise<readonly string[]>) => run().catch(() => []);
  return Object.freeze({
    works: wire.works,
    ready: () => wire.ready().catch(() => false),
    near: () => askedNear(wire),
    putContext: async (messages: readonly Message[]) => {
      const texts = textsOf(messages);
      return texts !== null && tried('a context was not taken', () => wire.putContext(pack(texts)));
    },
    contextHeard: () => contextHeard(wire),
    tell: (message: Message) => tell(wire, message),
    ask: (message: Message) => ask(wire, message),
    sendFile: (uri: string) => tried('a file was not taken', () => wire.sendFile(uri)),
    filesGoing: () => list(wire.filesGoing),
    listen: (heard: Heard) => listen(wire, heard),
  });
}
