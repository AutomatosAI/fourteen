// The one GET the move pictures' fetch makes (moves/wger.ts). Not `fetch`: node:https takes the
// lookup its connection uses, so the address checked is the address connected to (addresses.ts).
//
// Every answer is bounded: one time limit for the whole call, body included; a size it stops reading
// past; status 200 only, so a redirect is never followed, to another host or to the same one. It
// sends no cookie, no key and nothing about any person. Nothing here logs or retries; an error is one
// of a fixed list and holds no address and no word of the answer.

import type { IncomingMessage } from 'node:http';
import { request as httpsRequest, type RequestOptions } from 'node:https';

import { isBareAddress, PrivateAddressError, publicLookup, type LookupAll } from './addresses.js';

export type WgerFailure = 'timeout' | 'network' | 'private_address' | 'refused' | 'too_large' | 'unreadable' | 'not_a_picture';

export class WgerError extends Error {
  readonly kind: WgerFailure;
  readonly status: number | null;

  constructor(kind: WgerFailure, status: number | null = null) {
    super(`wger: ${kind}.`);
    this.name = 'WgerError';
    this.kind = kind;
    this.status = status;
  }
}

export type Ask = Readonly<{ accept: string; maxBytes: number }>;
export type Got = Readonly<{ type: string; bytes: Buffer }>;
/** One https GET: a 200's whole body, or a WgerError. */
export type Get = (url: URL, ask: Ask) => Promise<Got>;

/** Names the app and no person. */
export const USER_AGENT = 'Fourteen-app-server/1.0';
export const GET_TIMEOUT_MS = 10_000;

export type SentRequest = Readonly<{
  on(event: 'response', listener: (response: IncomingMessage) => void): unknown;
  on(event: 'error', listener: (error: Error) => void): unknown;
  end(): unknown;
}>;
export type SendRequest = (url: URL, options: RequestOptions) => SentRequest;

/** `send` and `resolve` are the tests' own in place of node:https and the machine's name lookup. */
export type GetOptions = Readonly<{ send?: SendRequest; resolve?: LookupAll; timeoutMs?: number }>;

function headOf(response: IncomingMessage, ask: Ask): string {
  if (response.statusCode !== 200) throw new WgerError('refused', response.statusCode ?? null);
  const encoding = response.headers['content-encoding'];
  if (encoding !== undefined && encoding !== 'identity') throw new WgerError('unreadable', 200);
  if (Number(response.headers['content-length'] ?? 0) > ask.maxBytes) throw new WgerError('too_large', 200);
  return response.headers['content-type'] ?? '';
}

/** The body, read no further than `maxBytes`. */
async function bodyOf(response: IncomingMessage, ask: Ask): Promise<Got> {
  try {
    const type = headOf(response, ask);
    const pieces: Buffer[] = [];
    let size = 0;
    for await (const piece of response as AsyncIterable<Buffer>) {
      size += piece.length;
      if (size > ask.maxBytes) throw new WgerError('too_large', 200);
      pieces.push(piece);
    }
    return { type, bytes: Buffer.concat(pieces) };
  } finally {
    response.destroy();
  }
}

function failureOf(error: unknown, timedOut: boolean): WgerError {
  if (error instanceof WgerError) return error;
  if (timedOut) return new WgerError('timeout');
  return new WgerError(error instanceof PrivateAddressError ? 'private_address' : 'network');
}

export function createGet(options: GetOptions = {}): Get {
  const send: SendRequest = options.send ?? ((url, sent) => httpsRequest(url, sent));
  return async (url, ask) => {
    if (url.protocol !== 'https:' || isBareAddress(url.hostname)) throw new WgerError('private_address');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? GET_TIMEOUT_MS);
    try {
      const response = await new Promise<IncomingMessage>((resolve, reject) => {
        const request = send(url, {
          method: 'GET',
          headers: { Accept: ask.accept, 'Accept-Encoding': 'identity', 'User-Agent': USER_AGENT },
          lookup: publicLookup(options.resolve),
          signal: controller.signal,
        });
        request.on('response', resolve);
        request.on('error', reject);
        request.end();
      });
      return await bodyOf(response, ask);
    } catch (error) {
      throw failureOf(error, controller.signal.aborted);
    } finally {
      clearTimeout(timer);
    }
  };
}
