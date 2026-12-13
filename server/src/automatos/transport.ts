// How the client sends one call to Automatos, for every route it uses. The key goes in the
// Authorization header and nowhere else; a redirect is never followed, so the key never goes to
// another address. A refusal's body is thrown away unread. Nothing here logs or retries.
//
// A JSON call has one time limit covering the answer and its body (`readJson`). A stream's limit
// covers the answer's head only (`openStream`); from then on the line reader's own limits hold
// (lines.ts), so a reply that streams for a minute is not cut off by the ten-second limit.

import type { z } from 'zod';

import { AutomatosError, type AutomatosFailure } from './errors.js';

/** A `fetch` the client may be given in place of the global one (the tests' fake). */
export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

export const DEFAULT_TIMEOUT_MS = 10_000;
/** The longest JSON answer read: a page of 100 messages of 20,000 characters is far under it. */
const ANSWER_MAX_CHARS = 4 * 1024 * 1024;

export type TransportOptions = Readonly<{
  apiUrl: string;
  serverKey: string;
  fetch?: FetchLike;
  timeoutMs?: number;
  now?: () => number;
}>;

export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export type Call = Readonly<{
  method: Method;
  path: string;
  body?: unknown;
  /** Extra headers (Idempotency-Key). Never the key: that is added here. */
  headers?: Readonly<Record<string, string>>;
  /** What the call reads back: JSON (the default), or the data-stream lines (text/plain). */
  accept?: string;
  /** The longest JSON answer this call reads; longer is unreadable. */
  maxChars?: number;
}>;

export type Sent = Readonly<{
  response: Response;
  /** Milliseconds since the call started. */
  elapsed: () => number;
  /** Ends the call's time limit (once its body is read, or once a stream is handed on). */
  settle: () => void;
  /** True once the time limit has fired. */
  timedOut: () => boolean;
}>;

function retryAfterOf(response: Response): number | null {
  const raw = response.headers.get('retry-after');
  if (raw === null || !/^\d{1,6}$/.test(raw.trim())) return null;
  return Math.max(1, Number(raw.trim()));
}

async function discard(response: Response): Promise<void> {
  try {
    await response.body?.cancel();
  } catch {
    // the body is not wanted; a failure to cancel it changes nothing about the refusal
  }
}

function headersOf(options: TransportOptions, call: Call): Record<string, string> {
  return {
    Authorization: `Bearer ${options.serverKey}`,
    ...(call.body === undefined ? {} : { 'Content-Type': 'application/json' }),
    Accept: call.accept ?? 'application/json',
    ...call.headers,
  };
}

function addressOf(options: TransportOptions, path: string): string {
  return `${options.apiUrl.replace(/\/+$/, '')}${path}`;
}

/** Sends the call; a 2xx answer's head, or an AutomatosError. The time limit runs until `settle`. */
export async function send(options: TransportOptions, call: Call): Promise<Sent> {
  const now = options.now ?? Date.now;
  const startedAt = now();
  const elapsed = (): number => now() - startedAt;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const settle = (): void => clearTimeout(timer);
  const fail = (kind: AutomatosFailure, status: number | null, wait: number | null = null): AutomatosError => {
    settle();
    return new AutomatosError(kind, status, elapsed(), wait);
  };
  let response: Response;
  try {
    response = await (options.fetch ?? fetch)(addressOf(options, call.path), {
      method: call.method,
      headers: headersOf(options, call),
      ...(call.body === undefined ? {} : { body: JSON.stringify(call.body) }),
      signal: controller.signal,
      redirect: 'error',
    });
  } catch {
    throw fail(controller.signal.aborted ? 'timeout' : 'network', null);
  }
  if (!response.ok) {
    await discard(response);
    throw fail('refused', response.status, retryAfterOf(response));
  }
  return { response, elapsed, settle, timedOut: () => controller.signal.aborted };
}

/** A 2xx answer's body as text, within the call's time limit. */
export async function textOf(sent: Sent): Promise<string> {
  try {
    return await sent.response.text();
  } catch {
    throw new AutomatosError(sent.timedOut() ? 'timeout' : 'network', sent.response.status, sent.elapsed());
  } finally {
    sent.settle();
  }
}

/** A 2xx answer read as JSON and checked with `schema`; anything else is unreadable. */
export async function readJson<S extends z.ZodType>(sent: Sent, schema: S, maxChars = ANSWER_MAX_CHARS): Promise<z.output<S>> {
  const text = await textOf(sent);
  const unreadable = (): AutomatosError =>
    new AutomatosError('unreadable', sent.response.status, sent.elapsed());
  if (text.length > maxChars) throw unreadable();
  let value: unknown;
  try {
    value = JSON.parse(text) as unknown;
  } catch {
    throw unreadable();
  }
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw unreadable();
  return parsed.data;
}

/** Sends a JSON call and reads its answer with `schema`. */
export async function exchange<S extends z.ZodType>(options: TransportOptions, call: Call, schema: S): Promise<z.output<S>> {
  return readJson(await send(options, call), schema, call.maxChars);
}

/** Sends a call whose answer is not read (a delete), within the time limit. */
export async function exchangeIgnoringBody(options: TransportOptions, call: Call): Promise<void> {
  await textOf(await send(options, call));
}

/** A stream's 2xx head; its body is the caller's from here, with the time limit ended. */
export async function openStream(options: TransportOptions, call: Call): Promise<Sent> {
  const sent = await send(options, { ...call, accept: 'text/plain' });
  sent.settle();
  if (sent.response.body === null) throw new AutomatosError('unreadable', sent.response.status, sent.elapsed());
  return sent;
}
