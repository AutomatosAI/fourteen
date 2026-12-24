// The messages between the iPhone and the Apple Watch (PRD-009 US-909; docs/watch-link.md is the
// contract, and says who sends what, when, and what the other does). One envelope for every kind: the
// version, the kind, an id, the mark of the person signed in and when it was made. A message crosses as
// one JSON text, never as a dictionary of values: WatchConnectivity takes no null, and the library
// writes an `id` of its own over ours. readMessage is the one way in: what does not fit is dropped, and
// only its kind may be logged, never `mark` or a word of it. writeMessage is the one way out: it keeps
// the fields named and answers null for anything the other side would drop. The watch does the same
// (targets/watch/Core/Sources/FourteenCore/Messages.swift), over the same examples (contract/). Pure.

import { z } from 'zod';

import {
  ActSchema,
  AnswerSchema,
  ClearSchema,
  DrySchema,
  FinishedSchema,
  HeldSchema,
  NoteSchema,
  PintSchema,
  RefSchema,
  RoomSchema,
  StateSchema,
  WorkoutThingSchema,
} from './messages-bodies';
import { MomentSchema } from './messages-workout';

/** Raised when a message changes shape or meaning, and only ever in a native build (the page says why). */
export const LINK_VERSION = 1;
/** The one key of every dictionary handed to WatchConnectivity. */
export const LINK_KEY = 'fourteen';
/** A context holds at most a note, the workout under way and its room. */
export const PACK_MOST = 3;

export type Side = 'phone' | 'watch';

export const BODIES = {
  note: NoteSchema,
  clear: ClearSchema,
  workout: WorkoutThingSchema,
  state: StateSchema,
  room: RoomSchema,
  held: HeldSchema,
  act: ActSchema,
  pint: PintSchema,
  dry: DrySchema,
  finished: FinishedSchema,
  answer: AnswerSchema,
} as const;
export type Kind = keyof typeof BODIES;
export const KINDS = Object.freeze(Object.keys(BODIES) as Kind[]);
export type Body<K extends Kind> = z.infer<(typeof BODIES)[K]>;

type Rule = Readonly<{
  /** The watch standard's four kinds (W7.3), and the answer to an Ask. */
  type: 'note' | 'fact' | 'ask' | 'thing' | 'answer';
  from: readonly Side[];
  carrier: 'context' | 'message_and_context' | 'message' | 'user_info' | 'file' | 'reply';
  /** The longest text, in UTF-16 units: at most three bytes each, however it is carried. */
  most: number;
}>;

const PHONE: readonly Side[] = ['phone'];
const WATCH: readonly Side[] = ['watch'];
const EITHER: readonly Side[] = ['phone', 'watch'];
const SMALL = 600;
const WITH_A_WORKOUT = 20_000;

export const RULES: Readonly<Record<Kind, Rule>> = Object.freeze({
  note: { type: 'note', from: PHONE, carrier: 'context', most: 8_000 },
  clear: { type: 'note', from: PHONE, carrier: 'context', most: SMALL },
  workout: { type: 'thing', from: PHONE, carrier: 'file', most: WITH_A_WORKOUT },
  state: { type: 'note', from: EITHER, carrier: 'message_and_context', most: WITH_A_WORKOUT },
  room: { type: 'note', from: PHONE, carrier: 'message_and_context', most: 3_000 },
  held: { type: 'note', from: WATCH, carrier: 'context', most: 1_000 },
  act: { type: 'ask', from: EITHER, carrier: 'message', most: SMALL },
  pint: { type: 'ask', from: WATCH, carrier: 'message', most: SMALL },
  dry: { type: 'fact', from: WATCH, carrier: 'user_info', most: SMALL },
  finished: { type: 'fact', from: WATCH, carrier: 'user_info', most: WITH_A_WORKOUT },
  answer: { type: 'answer', from: EITHER, carrier: 'reply', most: SMALL },
} as const);
export const TEXT_MOST = WITH_A_WORKOUT;

/** An id of its own, the mark of the person signed in, and when it was made. */
export type Stamp = Readonly<{ id: string; mark: string | null; at: number }>;
export type MessageOf<K extends Kind> = Readonly<
  Stamp & { v: typeof LINK_VERSION; kind: K; body: Body<K> }
>;
export type Message = { [K in Kind]: MessageOf<K> }[Kind];

export type Why = 'json' | 'version' | 'kind' | 'direction' | 'size' | 'shape';
/** `mark` is for the clearing (a note of another version may still say someone else is here). */
export type Dropped = Readonly<{ kind: Kind | 'unknown'; why: Why; mark: string | null }>;
export type Read =
  | Readonly<{ message: Message; dropped?: undefined }>
  | Readonly<{ dropped: Dropped; message?: undefined }>;

/** All a log line says of a message: which of the link's messages it is, never its mark or a word of it. */
export const nameOf = (of: Readonly<{ kind: Kind | 'unknown' }>): string => of.kind;

/** Nobody is signed in: only these say so. */
const MAY_HAVE_NO_MARK: readonly Kind[] = ['clear', 'answer'];

const EnvelopeSchema = z.object({
  v: z.literal(LINK_VERSION),
  kind: z.string(),
  id: RefSchema,
  mark: RefSchema.nullable(),
  at: MomentSchema,
  body: z.unknown(),
});

/** What every version of the envelope has said and will say, read as far as it goes. */
const HeadSchema = z.object({
  v: z.unknown(),
  kind: z.string().catch(''),
  id: RefSchema.catch(''),
  mark: RefSchema.nullable().catch(null),
  at: MomentSchema.catch(0),
});
type Head = z.infer<typeof HeadSchema>;

const isKind = (kind: string): kind is Kind => Object.hasOwn(BODIES, kind);
const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Nothing was dropped or filled in as it was read: the same fields all the way down. */
function sameFields(raw: unknown, read: unknown): boolean {
  if (Array.isArray(raw)) {
    return (
      Array.isArray(read) &&
      raw.length === read.length &&
      raw.every((each, at) => sameFields(each, read[at]))
    );
  }
  if (!isRecord(raw)) return raw === read;
  if (!isRecord(read)) return false;
  const keys = Object.keys(raw);
  return (
    keys.length === Object.keys(read).length &&
    keys.every((key) => Object.hasOwn(read, key) && sameFields(raw[key], read[key]))
  );
}

function parsed(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

const drop = (kind: Dropped['kind'], why: Why, mark: string | null = null): Read => ({
  dropped: { kind, why, mark },
});

/** A message whole and of this version, or null; `raw` keeps nothing the schemas do not name. */
function wholeMessage(kind: Kind, raw: unknown): Message | null {
  const envelope = EnvelopeSchema.safeParse(raw);
  if (!envelope.success) return null;
  if (envelope.data.mark === null && !MAY_HAVE_NO_MARK.includes(kind)) return null;
  const body = BODIES[kind].safeParse(envelope.data.body);
  return body.success ? ({ ...envelope.data, body: body.data } as Message) : null;
}

/** A clear is obeyed whatever its version and whatever else it says; with no mark, all of it goes. */
const cleared = ({ id, mark, at }: Head): Read => ({
  message: { v: LINK_VERSION, kind: 'clear', id, mark, at, body: {} },
});

/** What is wrong with a message before its own part is read, in the order both sides look. */
function faultOf(head: Head, long: number, from: Side): Why | null {
  if (head.v !== LINK_VERSION) return 'version';
  if (!isKind(head.kind)) return 'kind';
  if (!RULES[head.kind].from.includes(from)) return 'direction';
  return long > RULES[head.kind].most ? 'size' : null;
}

/** One text the other side sent (`from`), as a message, or dropped with why. */
export function readMessage(text: unknown, from: Side): Read {
  if (typeof text !== 'string') return drop('unknown', 'json');
  if (text.length > TEXT_MOST) return drop('unknown', 'size');
  const raw = parsed(text);
  return isRecord(raw) ? readRecord(raw, text.length, from) : drop('unknown', 'json');
}

function readRecord(raw: Readonly<Record<string, unknown>>, long: number, from: Side): Read {
  const head = HeadSchema.parse(raw);
  if (head.kind === 'clear' && from === 'phone') return cleared(head);
  const kind = isKind(head.kind) ? head.kind : 'unknown';
  const fault = faultOf(head, long, from);
  if (fault !== null) return drop(kind, fault, head.mark);
  const message = kind === 'unknown' ? null : wholeMessage(kind, raw);
  return message !== null && sameFields(raw, message)
    ? { message }
    : drop(kind, 'shape', head.mark);
}

/** A message of one kind, ready for writeMessage. */
export function makeMessage<K extends Kind>(kind: K, stamp: Stamp, body: Body<K>): MessageOf<K> {
  return { v: LINK_VERSION, kind, id: stamp.id, mark: stamp.mark, at: stamp.at, body };
}

/** The text to send, with only the fields named; null when the other side would drop it. */
export function writeMessage(message: Message, from: Side): string | null {
  const whole = wholeMessage(message.kind, message);
  if (whole === null) return null;
  const text = JSON.stringify(whole);
  return readMessage(text, from).message === undefined ? null : text;
}

/** What WatchConnectivity is handed, on every carrier but a file: texts under one key. */
export type Pack = Readonly<Record<typeof LINK_KEY, readonly string[]>>;

export const pack = (texts: readonly string[]): Pack => ({ [LINK_KEY]: [...texts] });

const PackSchema = z.object({ [LINK_KEY]: z.array(z.string()).max(PACK_MOST) });

/** The texts in a dictionary that arrived; none in one that is not ours. */
export function unpack(payload: unknown): readonly string[] {
  const read = PackSchema.safeParse(payload);
  return read.success ? read.data[LINK_KEY] : [];
}
