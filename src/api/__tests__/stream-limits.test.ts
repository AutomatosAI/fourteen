// An opened stream's limits (private finding H6): silent past its idle timeout, more than its total
// in all, or one line or event over its cap, and the stream is ended: the request is aborted and
// the body's reader cancelled. The template proved them through its chat turn and live events,
// which went with those features; here they are proved on client.stream() itself.

import { describe, expect, it, vi } from 'vitest';

import { decodeChunks } from '../body';
import { createApiClient } from '../client';
import { ApiError } from '../errors';
import type { Route } from '../routes';
import { StreamLimitError, checkLines, limitedChunks } from '../stream-limits';
import type { StreamingResponse, TransportRequest } from '../transport-types';
import { SERVER, fakeTransport, type FakeTransport } from './fake-transport';

const EVENTS: Route = { method: 'GET', path: '/v1/events' };

function clientWith(transport: FakeTransport, limits: { idle?: number; max?: number } = {}) {
  return createApiClient({
    server: SERVER,
    getToken: async () => 'jwt.token.value',
    transport,
    ...(limits.idle === undefined ? {} : { streamIdleTimeoutMs: limits.idle }),
    ...(limits.max === undefined ? {} : { streamMaxDurationMs: limits.max }),
  });
}

type Watched = { response: StreamingResponse; cancelled: () => boolean };

/**
 * A real byte stream that sends `parts`, then waits for more that never come; a read pending when
 * the request aborts fails, as fetch's does. `cancelled` says whether its reader was cancelled.
 */
function bodyOf(request: TransportRequest, parts: readonly string[]): Watched {
  const encoder = new TextEncoder();
  let next = 0;
  let cancelled = false;
  const body = new ReadableStream<Uint8Array>({
    pull: (controller) => {
      const part = parts[next];
      next += 1;
      if (part !== undefined) return controller.enqueue(encoder.encode(part));
      return new Promise<void>((_, reject) => {
        const fail = () => reject(new Error('Aborted'));
        if (request.signal.aborted) fail();
        else request.signal.addEventListener('abort', fail, { once: true });
      });
    },
    cancel: () => {
      cancelled = true;
    },
  });
  const response: StreamingResponse = {
    status: 200,
    header: () => null,
    bytes: async () => new Uint8Array(0),
    chunks: () => decodeChunks(body),
  };
  return { response, cancelled: () => cancelled };
}

function watching(parts: readonly string[]) {
  const seen: { body: Watched | null } = { body: null };
  const transport = fakeTransport((request) => {
    seen.body = bodyOf(request, parts);
    return seen.body.response;
  });
  return { transport, cancelled: () => seen.body?.cancelled() ?? false };
}

/** Every chunk read before the stream ended, and what ended it (null at a plain end). */
async function readAll(response: StreamingResponse) {
  const seen: string[] = [];
  try {
    for await (const chunk of response.chunks()) seen.push(chunk);
    return { seen, error: null as unknown };
  } catch (error) {
    return { seen, error };
  }
}

describe('a stream the client opened, under its limits', () => {
  it('the idle timeout ends it and aborts its request, which fails the pending read', async () => {
    const { transport } = watching(['one']);
    const response = await clientWith(transport, { idle: 20 }).stream(EVENTS);
    const { seen, error } = await readAll(response);
    expect(seen).toEqual(['one']);
    expect(error).toBeInstanceOf(StreamLimitError);
    expect(error).toMatchObject({ limit: 'idle' });
    expect(transport.calls[0]?.signal.aborted).toBe(true);
  });

  it('its total time ends it however steadily it sends, and aborts its request', async () => {
    const transport = fakeTransport((request) => ({
      status: 200,
      header: () => null,
      bytes: async () => new Uint8Array(0),
      chunks: async function* () {
        while (!request.signal.aborted) {
          yield ': hb\n\n';
          await new Promise((resolve) => setTimeout(resolve, 5));
        }
      },
    }));
    const response = await clientWith(transport, { max: 30 }).stream(EVENTS);
    const { error } = await readAll(response);
    expect(error).toMatchObject({ name: 'StreamLimitError', limit: 'time' });
    expect(transport.calls[0]?.signal.aborted).toBe(true);
  });

  it('a stream that keeps sending inside its idle timeout runs on to its end', async () => {
    const transport = fakeTransport(() => ({
      status: 200,
      header: () => null,
      bytes: async () => new Uint8Array(0),
      chunks: async function* () {
        for (const word of ['a', 'b', 'c']) {
          await new Promise((resolve) => setTimeout(resolve, 10));
          yield word;
        }
      },
    }));
    const response = await clientWith(transport, { idle: 40 }).stream(EVENTS);
    expect(await readAll(response)).toEqual({ seen: ['a', 'b', 'c'], error: null });
  });

  it('a refusal comes back as its kind before any chunk is read', async () => {
    const transport = fakeTransport(() => ({
      status: 403,
      header: () => null,
      bytes: async () => new Uint8Array(0),
      chunks: async function* () {
        yield* [];
      },
    }));
    const error = await clientWith(transport)
      .stream(EVENTS)
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ kind: 'forbidden' });
  });
});

describe('limitedChunks', () => {
  async function* of(chunks: readonly string[]) {
    yield* chunks;
  }

  it('passes the chunks through untouched within its limits', async () => {
    const seen: string[] = [];
    for await (const chunk of limitedChunks(
      of(['ab', 'cd']),
      { idleMs: 50, maxChars: 4, maxMs: 60_000 },
      vi.fn(),
    ))
      seen.push(chunk);
    expect(seen).toEqual(['ab', 'cd']);
  });

  it('ends a stream over its total, and calls end so the request is aborted', async () => {
    const end = vi.fn();
    const seen: string[] = [];
    const error = await (async () => {
      for await (const chunk of limitedChunks(
        of(['ab', 'cd', 'e']),
        { idleMs: 50, maxChars: 4, maxMs: 60_000 },
        end,
      ))
        seen.push(chunk);
    })().catch((caught: unknown) => caught);
    expect(error).toMatchObject({ name: 'StreamLimitError', limit: 'total' });
    expect(seen).toEqual(['ab', 'cd']);
    expect(end).toHaveBeenCalledTimes(1);
  });

  it('ends a stream open past its total time, however steadily it sends, on the clock', async () => {
    const end = vi.fn();
    let now = 0;
    async function* steady() {
      for (;;) {
        now += 10; // a character every 10 ms of the clock: never idle
        yield 'x';
      }
    }
    const seen: string[] = [];
    const error = await (async () => {
      for await (const chunk of limitedChunks(
        steady(),
        { idleMs: 50, maxChars: 1_000, maxMs: 35 },
        end,
        () => now,
      ))
        seen.push(chunk);
    })().catch((caught: unknown) => caught);
    expect(error).toMatchObject({ name: 'StreamLimitError', limit: 'time' });
    expect(seen).toHaveLength(4); // the fourth was asked for at 30 ms, inside the 35
    expect(end).toHaveBeenCalledTimes(1);
  });

  it('ends a stream whose next chunk would come after its total time, without waiting for it', async () => {
    const end = vi.fn();
    const never = {
      [Symbol.asyncIterator]: () => ({ next: () => new Promise<never>(() => undefined) }),
    };
    const reading = limitedChunks(never, { idleMs: 1_000, maxChars: 4, maxMs: 10 }, end).next();
    await expect(reading).rejects.toMatchObject({ limit: 'time' });
    expect(end).toHaveBeenCalledTimes(1);
  });

  it('ends a silent stream at once, without waiting on the read', async () => {
    const end = vi.fn();
    const never = {
      [Symbol.asyncIterator]: () => ({ next: () => new Promise<never>(() => undefined) }),
    };
    const reading = limitedChunks(never, { idleMs: 10, maxChars: 4, maxMs: 60_000 }, end).next();
    await expect(reading).rejects.toMatchObject({ limit: 'idle' });
    expect(end).toHaveBeenCalledTimes(1);
  });

  it('passes a failing read on as it is, without ending the request itself', async () => {
    const end = vi.fn();
    async function* broken(): AsyncGenerator<string> {
      yield 'a';
      throw new Error('connection reset');
    }
    const iterator = limitedChunks(broken(), { idleMs: 50, maxChars: 10, maxMs: 60_000 }, end);
    await iterator.next();
    await expect(iterator.next()).rejects.toThrow('connection reset');
    expect(end).not.toHaveBeenCalled();
  });
});

describe('checkLines', () => {
  it('lets a line at its cap through and ends one over it as stream', () => {
    expect(() => checkLines(['abc', 'abcd'], 4)).not.toThrow();
    const error = (() => {
      try {
        checkLines(['abcde'], 4);
        return null;
      } catch (caught) {
        return caught;
      }
    })();
    expect(error).toMatchObject({ kind: 'stream' });
    expect(String((error as Error).cause)).not.toContain('abcde');
  });
});
