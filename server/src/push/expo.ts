// Expo's push service, called with fetch and no SDK: the one place the server sends a push
// (eslint.config.js lifts the fetch rule for this file). The address is EXPO_PUSH_URL (https, Expo's
// own unless set); EXPO_ACCESS_TOKEN, when set, goes in the Authorization header and nowhere else.
//
//   POST {url}/send          up to 100 messages: a ticket each, in order
//   POST {url}/getReceipts   up to 1000 ticket ids: a receipt for each one that is ready
//
// A redirect is never followed. Every answer is checked with zod; anything else is a PushError of
// one kind (timeout, network, refused, unreadable) whose message holds no address, token or body.
// Nothing here logs or retries: the caller logs the kind.
//
// iPhone and Android are one path: both send an Expo push token of the same shape, every message
// carries the same fields, and a ticket's or a receipt's DeviceNotRegistered drops the token on
// either. Two fields matter on Android only, and every message carries them:
// - channelId PUSH_CHANNEL_ID: Android shows a message only through a notification channel the
//   phone has made, and the app makes this one before it registers a token;
// - priority 'high': Expo's default is 'high' on iOS but 'normal' on Android, where a normal message
//   does not wake a sleeping phone and may arrive late. Every push is a visible notification about
//   the group (a mention, a message, a check-in), so Android gets what iOS already gets.

import { z } from 'zod';

export type PushFetch = (input: string, init: RequestInit) => Promise<Response>;

export type ExpoOptions = Readonly<{
  url: string;
  accessToken: string | null;
  fetch?: PushFetch;
  timeoutMs?: number;
}>;

/** The Android notification channel every push goes through: the app makes a channel with exactly
 * this id (docs/api.md, "What is pushed"). */
export const PUSH_CHANNEL_ID = 'group';
/** Expo's delivery priority for every push (above). */
export const PUSH_PRIORITY = 'high';

export type ExpoMessage = Readonly<{
  to: string;
  title: string;
  body: string;
  data: Readonly<Record<string, string>>;
  channelId: typeof PUSH_CHANNEL_ID;
  priority: typeof PUSH_PRIORITY;
}>;

/** What Expo said about one message: a ticket to read later, the token gone, or another error. */
export type Ticket =
  | Readonly<{ kind: 'ok'; token: string; id: string }>
  | Readonly<{ kind: 'gone'; token: string }>
  | Readonly<{ kind: 'error'; token: string }>;

export type Receipt = 'ok' | 'gone' | 'error';

export interface Expo {
  send(messages: readonly ExpoMessage[]): Promise<Ticket[]>;
  /** The receipts that are ready, by ticket id. */
  receipts(ids: readonly string[]): Promise<ReadonlyMap<string, Receipt>>;
}

export type PushFailure = 'timeout' | 'network' | 'refused' | 'unreadable';

export class PushError extends Error {
  readonly kind: PushFailure;
  readonly status: number | null;

  constructor(kind: PushFailure, status: number | null) {
    super(`Expo's push service: ${kind}.`);
    this.name = 'PushError';
    this.kind = kind;
    this.status = status;
  }
}

export const SEND_CHUNK = 100;
export const RECEIPTS_CHUNK = 1000;
const DEFAULT_TIMEOUT_MS = 10_000;
const ANSWER_MAX_CHARS = 1024 * 1024;
const NOT_REGISTERED = 'DeviceNotRegistered';
export const TICKET_ID = /^[A-Za-z0-9-]{1,128}$/;

const Details = z.object({ error: z.string().optional() }).optional();
const TicketShape = z.union([
  z.object({ status: z.literal('ok'), id: z.string().regex(TICKET_ID) }),
  z.object({ status: z.literal('error'), details: Details }),
]);
const SendAnswer = z.object({ data: z.array(TicketShape) });
const ReceiptsAnswer = z.object({
  data: z.record(z.string(), z.object({ status: z.enum(['ok', 'error']), details: Details })),
});

async function post<S extends z.ZodType>(options: ExpoOptions, path: string, body: unknown, schema: S): Promise<z.output<S>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  try {
    const response = await (options.fetch ?? fetch)(`${options.url}${path}`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(options.accessToken === null ? {} : { Authorization: `Bearer ${options.accessToken}` }),
      },
      body: JSON.stringify(body),
      signal: controller.signal,
      redirect: 'error',
    }).catch(() => {
      throw new PushError(controller.signal.aborted ? 'timeout' : 'network', null);
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      throw new PushError('refused', response.status);
    }
    return parsed(await textOf(response, controller), schema, response.status);
  } finally {
    clearTimeout(timer);
  }
}

async function textOf(response: Response, controller: AbortController): Promise<string> {
  try {
    return await response.text();
  } catch {
    throw new PushError(controller.signal.aborted ? 'timeout' : 'network', response.status);
  }
}

function parsed<S extends z.ZodType>(text: string, schema: S, status: number): z.output<S> {
  if (text.length > ANSWER_MAX_CHARS) throw new PushError('unreadable', status);
  let value: unknown;
  try {
    value = JSON.parse(text) as unknown;
  } catch {
    throw new PushError('unreadable', status);
  }
  const checked = schema.safeParse(value);
  if (!checked.success) throw new PushError('unreadable', status);
  return checked.data;
}

function ticketOf(token: string, shape: z.infer<typeof TicketShape>): Ticket {
  if (shape.status === 'ok') return { kind: 'ok', token, id: shape.id };
  return shape.details?.error === NOT_REGISTERED ? { kind: 'gone', token } : { kind: 'error', token };
}

function chunks<T>(items: readonly T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) => items.slice(index * size, (index + 1) * size));
}

async function send(options: ExpoOptions, messages: readonly ExpoMessage[]): Promise<Ticket[]> {
  const tickets: Ticket[][] = [];
  for (const chunk of chunks(messages, SEND_CHUNK)) {
    const answer = await post(options, '/send', chunk, SendAnswer);
    if (answer.data.length !== chunk.length) throw new PushError('unreadable', null);
    tickets.push(chunk.map((message, index) => ticketOf(message.to, answer.data[index] ?? { status: 'error', details: undefined })));
  }
  return tickets.flat();
}

async function receipts(options: ExpoOptions, ids: readonly string[]): Promise<ReadonlyMap<string, Receipt>> {
  const found: [string, Receipt][] = [];
  for (const chunk of chunks(ids, RECEIPTS_CHUNK)) {
    const answer = await post(options, '/getReceipts', { ids: chunk }, ReceiptsAnswer);
    for (const [id, receipt] of Object.entries(answer.data)) {
      const kind: Receipt = receipt.status === 'ok' ? 'ok' : receipt.details?.error === NOT_REGISTERED ? 'gone' : 'error';
      found.push([id, kind]);
    }
  }
  return new Map(found);
}

export function createExpo(options: ExpoOptions): Expo {
  const o = Object.freeze({ ...options, url: options.url.replace(/\/+$/, '') });
  return Object.freeze({
    send: (messages: readonly ExpoMessage[]) => send(o, messages),
    receipts: (ids: readonly string[]) => receipts(o, ids),
  });
}
