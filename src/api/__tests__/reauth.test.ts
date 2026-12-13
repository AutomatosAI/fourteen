// The one retry after a 401 (reauth.ts), through the client: a 401 asks the provider once for a
// fresh token and sends the same call again; only a 401 on the fresh token, or no fresh token, ends
// the session, and only the session the call was made in. A 429, a 5xx or a network failure ends
// nothing and is not retried.

import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { createApiClient, type ApiClientOptions } from '../client';
import { ApiError } from '../errors';
import { freshTokenOnce } from '../reauth';
import type { Route } from '../routes';
import { SERVER, fakeTransport, jsonReply, reply, type FakeTransport } from './fake-transport';

const ME: Route = { method: 'GET', path: '/v1/me' };
const POST_ENTRY: Route = { method: 'POST', path: '/v1/entries' };
const MeSchema = z.object({ id: z.string() });
const STALE = 'stale.token';
const FRESH = 'fresh.token';

type Spies = {
  readonly onAuthExpired: ReturnType<typeof vi.fn>;
  readonly getFreshToken: ReturnType<typeof vi.fn>;
};

function clientWith(
  transport: FakeTransport,
  overrides: Partial<ApiClientOptions> = {},
): Spies & { readonly client: ReturnType<typeof createApiClient> } {
  const onAuthExpired = vi.fn();
  const getFreshToken = vi.fn(async (): Promise<string | null> => FRESH);
  const client = createApiClient({
    server: SERVER,
    getToken: async () => STALE,
    getFreshToken,
    onAuthExpired,
    transport,
    ...overrides,
  });
  return { client, onAuthExpired, getFreshToken };
}

/** Answers by the bearer: the stale token is refused, the fresh one gets `fresh`. */
function byToken(fresh: number) {
  return fakeTransport((request) =>
    request.headers.Authorization === `Bearer ${FRESH}`
      ? fresh === 200
        ? jsonReply(200, { id: 'me' })
        : reply(fresh)
      : reply(401),
  );
}

async function failureOf(promise: Promise<unknown>): Promise<ApiError> {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught,
  );
  if (!(error instanceof ApiError)) throw new Error(`expected an ApiError, got ${String(error)}`);
  return error;
}

describe('a 401, then the fresh token', () => {
  it('401 then 200: one fresh token asked, the call answered, the person stays signed in', async () => {
    const transport = byToken(200);
    const { client, onAuthExpired, getFreshToken } = clientWith(transport);
    await expect(client.request(ME, { schema: MeSchema })).resolves.toEqual({ id: 'me' });
    expect(getFreshToken).toHaveBeenCalledTimes(1);
    expect(transport.calls.map((call) => call.headers.Authorization)).toEqual([
      `Bearer ${STALE}`,
      `Bearer ${FRESH}`,
    ]);
    expect(onAuthExpired).not.toHaveBeenCalled();
  });

  it('sends the same call again, with the same body', async () => {
    const transport = byToken(200);
    const { client } = clientWith(transport);
    await client.request(POST_ENTRY, { body: { kilos: 0, note: 'same' } });
    const [first, second] = transport.calls;
    expect(second?.method).toBe('POST');
    expect(second?.url).toBe(first?.url);
    expect(second?.body).toBe(first?.body);
    expect(second?.body).toBe(JSON.stringify({ kilos: 0, note: 'same' }));
  });

  it('401 then 401: the session ends once, and there is no second retry', async () => {
    const transport = byToken(401);
    const { client, onAuthExpired, getFreshToken } = clientWith(transport);
    const error = await failureOf(client.request(ME));
    expect(error).toMatchObject({ kind: 'auth', status: 401 });
    expect(transport.calls).toHaveLength(2);
    expect(getFreshToken).toHaveBeenCalledTimes(1);
    expect(onAuthExpired).toHaveBeenCalledTimes(1);
    expect(onAuthExpired.mock.calls[0]?.[0]).toBe(error);
  });

  it('a burst of 401s shares one fresh token and ends the session once', async () => {
    const transport = byToken(401);
    const { client, onAuthExpired, getFreshToken } = clientWith(transport);
    await Promise.allSettled([client.request(ME), client.request(ME), client.request(ME)]);
    expect(getFreshToken).toHaveBeenCalledTimes(1);
    expect(onAuthExpired).toHaveBeenCalledTimes(1);
  });

  it('retries a stream and a binary call the same way', async () => {
    const transport = byToken(200);
    const { client, onAuthExpired } = clientWith(transport);
    await client.stream(ME);
    await client.binary(ME);
    expect(transport.calls.map((call) => call.headers.Authorization)).toEqual([
      `Bearer ${STALE}`,
      `Bearer ${FRESH}`,
      `Bearer ${STALE}`,
      `Bearer ${FRESH}`,
    ]);
    expect(onAuthExpired).not.toHaveBeenCalled();
  });
});

describe('no fresh token to be had', () => {
  it('the provider answers null (signed out): the session ends, nothing is sent again', async () => {
    const transport = byToken(200);
    const { client, onAuthExpired } = clientWith(transport, { getFreshToken: async () => null });
    const error = await failureOf(client.request(ME));
    expect(error.status).toBe(401);
    expect(transport.calls).toHaveLength(1);
    expect(onAuthExpired).toHaveBeenCalledTimes(1);
  });

  it('the provider cannot be reached: its error passes through and ends nothing', async () => {
    const offline = new ApiError('network', { cause: new Error('offline') });
    const transport = byToken(200);
    const { client, onAuthExpired } = clientWith(transport, {
      getFreshToken: async () => {
        throw offline;
      },
    });
    expect(await failureOf(client.request(ME))).toBe(offline);
    expect(transport.calls).toHaveLength(1);
    expect(onAuthExpired).not.toHaveBeenCalled();
  });

  it('no fresh-token call given: a 401 ends the session at once, with no retry', async () => {
    const transport = byToken(200);
    const { client, onAuthExpired } = clientWith(transport, { getFreshToken: undefined });
    await failureOf(client.request(ME));
    expect(transport.calls).toHaveLength(1);
    expect(onAuthExpired).toHaveBeenCalledTimes(1);
  });
});

describe('only the session the call was made in', () => {
  it('a call from an earlier session: its 401 ends nothing and is never re-sent', async () => {
    const transport = byToken(200);
    let current = 'session-1';
    const isCurrent = () => current === 'session-1';
    const refused = fakeTransport(() => {
      current = 'session-2'; // a new session started while the call was out
      return reply(401);
    });
    const { client, onAuthExpired, getFreshToken } = clientWith(refused, { isCurrent });
    expect((await failureOf(client.request(ME))).status).toBe(401);
    expect(getFreshToken).not.toHaveBeenCalled();
    expect(onAuthExpired).not.toHaveBeenCalled();
    expect(refused.calls).toHaveLength(1);
    expect(transport.calls).toHaveLength(0);
  });

  it('the session changes while the fresh token is asked for: not sent with it, ends nothing', async () => {
    let current = true;
    const transport = byToken(200);
    const { client, onAuthExpired } = clientWith(transport, {
      isCurrent: () => current,
      getFreshToken: async () => {
        current = false;
        return 'newer.session.token';
      },
    });
    await failureOf(client.request(ME));
    expect(transport.calls).toHaveLength(1);
    expect(onAuthExpired).not.toHaveBeenCalled();
  });

  it('the fresh token is refused after the session changed: the newer session is untouched', async () => {
    let current = true;
    const transport = fakeTransport((request) => {
      if (request.headers.Authorization === `Bearer ${FRESH}`) current = false;
      return reply(401);
    });
    const { client, onAuthExpired } = clientWith(transport, { isCurrent: () => current });
    await failureOf(client.request(ME));
    expect(transport.calls).toHaveLength(2);
    expect(onAuthExpired).not.toHaveBeenCalled();
  });
});

describe('not a 401', () => {
  it.each([429, 502, 500, 503])('a %i is not retried and ends no session', async (status) => {
    const transport = fakeTransport(() => reply(status));
    const { client, onAuthExpired, getFreshToken } = clientWith(transport);
    expect((await failureOf(client.request(ME))).status).toBe(status);
    expect(transport.calls).toHaveLength(1);
    expect(getFreshToken).not.toHaveBeenCalled();
    expect(onAuthExpired).not.toHaveBeenCalled();
  });

  it('a network failure is not retried and ends no session', async () => {
    const transport = fakeTransport(() => Promise.reject(new TypeError('Network request failed')));
    const { client, onAuthExpired, getFreshToken } = clientWith(transport);
    expect((await failureOf(client.request(ME))).kind).toBe('network');
    expect(transport.calls).toHaveLength(1);
    expect(getFreshToken).not.toHaveBeenCalled();
    expect(onAuthExpired).not.toHaveBeenCalled();
  });
});

describe('freshTokenOnce', () => {
  it('shares one ask while it is in flight, and asks again once it has settled', async () => {
    let answer = (_token: string) => undefined as void;
    const ask = vi.fn(
      () =>
        new Promise<string | null>((resolve) => {
          answer = resolve;
        }),
    );
    const fresh = freshTokenOnce(ask);
    const first = fresh(STALE);
    const joined = fresh(STALE);
    expect(ask).toHaveBeenCalledTimes(1);
    answer(FRESH);
    await expect(Promise.all([first, joined])).resolves.toEqual([FRESH, FRESH]);
    const again = fresh(STALE);
    expect(ask).toHaveBeenCalledTimes(2);
    answer('fresher.token');
    await expect(again).resolves.toBe('fresher.token');
  });

  it('the same refused token twice, 90 seconds apart, asks the provider twice', async () => {
    vi.useFakeTimers();
    try {
      const transport = byToken(200);
      const { client, getFreshToken, onAuthExpired } = clientWith(transport);
      await client.request(ME);
      await vi.advanceTimersByTimeAsync(90_000);
      await client.request(ME);
      expect(getFreshToken).toHaveBeenCalledTimes(2);
      expect(onAuthExpired).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('asks again after a failed ask, and for another refused token', async () => {
    let fail = true;
    const ask = vi.fn(async () => {
      if (fail) throw new ApiError('network');
      return FRESH;
    });
    const fresh = freshTokenOnce(ask);
    await expect(fresh(STALE)).rejects.toBeInstanceOf(ApiError);
    fail = false;
    await expect(fresh(STALE)).resolves.toBe(FRESH);
    expect(ask).toHaveBeenCalledTimes(2);
    await fresh('another.token');
    expect(ask).toHaveBeenCalledTimes(3);
  });
});
