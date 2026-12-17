import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { createApiClient, type ApiClientOptions } from '../client';
import { isNoAnswer } from '../deadline';
import { ApiError, isAbortError, userMessage } from '../errors';
import type { Route } from '../routes';
import {
  SERVER,
  fakeTransport,
  hangUntilAborted,
  jsonReply,
  reply,
  type FakeTransport,
} from './fake-transport';

const GET_GROUP: Route = { method: 'GET', path: '/v1/groups/{groupId}' };
const POST_UPLOAD: Route = { method: 'POST', path: '/v1/uploads' };
const ME: Route = { method: 'GET', path: '/v1/me' };
const MeSchema = z.object({ id: z.string(), name: z.string() });
const USER_ID = '7f1c2a54-0000-4000-8000-000000000001';
/** Room for the stream test's short body, read whole. */
const WHOLE_BODY_CAP = 1024;

function clientWith(transport: FakeTransport, overrides: Partial<ApiClientOptions> = {}) {
  return createApiClient({
    server: SERVER,
    getToken: async () => 'jwt.token.value',
    transport,
    ...overrides,
  });
}

async function failureOf(promise: Promise<unknown>): Promise<ApiError> {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught,
  );
  if (!(error instanceof ApiError)) throw new Error(`expected an ApiError, got ${String(error)}`);
  return error;
}

describe('headers', () => {
  it('sends the bearer, and no other header', async () => {
    const transport = fakeTransport(() => reply(204));
    await clientWith(transport).request(ME);
    expect(transport.calls[0]?.headers).toEqual({ Authorization: 'Bearer jwt.token.value' });
  });

  it('sends no header when signed out', async () => {
    const transport = fakeTransport(() => reply(204));
    await clientWith(transport, { getToken: async () => null }).request(ME);
    expect(transport.calls[0]?.headers).toEqual({});
  });

  it('asks for the token at call time, so a refreshed token is used on the next call', async () => {
    let token: string | null = null;
    const transport = fakeTransport(() => reply(204));
    const client = clientWith(transport, { getToken: async () => token });
    await client.request(ME);
    token = 'second';
    await client.request(ME);
    expect(transport.calls.map((call) => call.headers.Authorization)).toEqual([
      undefined,
      'Bearer second',
    ]);
  });

  it('refuses a token that could forge a header', async () => {
    const transport = fakeTransport(() => reply(204));
    const client = clientWith(transport, { getToken: async () => 'abc\r\nX-Evil: 1' });
    expect((await failureOf(client.request(ME))).kind).toBe('auth');
    expect(transport.calls).toHaveLength(0);
  });

  it('maps a failing token getter to a network error and keeps an ApiError as it is', async () => {
    const transport = fakeTransport(() => reply(204));
    const offline = clientWith(transport, { getToken: () => Promise.reject(new Error('offline')) });
    expect((await failureOf(offline.request(ME))).kind).toBe('network');
    const typed = clientWith(transport, { getToken: () => Promise.reject(new ApiError('auth')) });
    expect((await failureOf(typed.request(ME))).kind).toBe('auth');
  });
});

describe('URLs and bodies', () => {
  it('fills path params and appends the query', async () => {
    const transport = fakeTransport(() => reply(204));
    await clientWith(transport).request(GET_GROUP, {
      params: { groupId: 'c-1_v2.x' },
      query: { limit: 20, status: 'active', skipped: undefined },
    });
    expect(transport.calls[0]?.url).toBe(
      'https://api.example.test/v1/groups/c-1_v2.x?limit=20&status=active',
    );
    expect(transport.calls[0]?.method).toBe('GET');
  });

  it('throws before sending when a path param is missing or a dot segment', async () => {
    const transport = fakeTransport(() => reply(204));
    const client = clientWith(transport);
    await expect(client.request(GET_GROUP)).rejects.toThrow(TypeError);
    await expect(client.request(GET_GROUP, { params: { groupId: '..' } })).rejects.toThrow(
      TypeError,
    );
    // a value that could leave its segment is refused by the builder itself, whatever the caller
    for (const groupId of ['a b/c?d', 'a%2F..%2Fb', 'a\\b']) {
      await expect(client.request(GET_GROUP, { params: { groupId } })).rejects.toThrow(TypeError);
    }
    expect(transport.calls).toHaveLength(0);
  });

  it('JSON-encodes a plain body with its content type', async () => {
    const transport = fakeTransport(() => reply(204));
    await clientWith(transport).request(
      { method: 'POST', path: '/v1/groups' },
      { body: { message: 'hi' } },
    );
    expect(transport.calls[0]?.body).toBe('{"message":"hi"}');
    expect(transport.calls[0]?.headers['Content-Type']).toBe('application/json');
  });

  it('passes FormData through untouched, with no content type of its own', async () => {
    const form = new FormData();
    form.append('file', new Blob(['hello'], { type: 'text/plain' }), 'note.txt');
    const transport = fakeTransport(() => jsonReply(200, { upload_id: 'up_1' }));
    const result = await clientWith(transport).request(POST_UPLOAD, {
      body: form,
      schema: z.object({ upload_id: z.string() }),
    });
    expect(transport.calls[0]?.body).toBe(form);
    expect(transport.calls[0]?.headers['Content-Type']).toBeUndefined();
    expect(result).toEqual({ upload_id: 'up_1' });
  });

  it('sends no body and no content type on a GET', async () => {
    const transport = fakeTransport(() => reply(204));
    await clientWith(transport).request(ME);
    expect(transport.calls[0]).not.toHaveProperty('body');
  });
});

describe('responses', () => {
  it('parses with the schema and drops unknown fields', async () => {
    const transport = fakeTransport(() =>
      jsonReply(200, { id: USER_ID, name: 'Ana', extra: { seats: 3 } }),
    );
    const me = await clientWith(transport).request(ME, { schema: MeSchema });
    expect(me).toEqual({ id: USER_ID, name: 'Ana' });
  });

  it('resolves undefined without a schema, so no unparsed body leaves the client', async () => {
    const transport = fakeTransport(() => jsonReply(200, { cancelled: true }));
    await expect(clientWith(transport).request(ME)).resolves.toBeUndefined();
  });

  it('maps a body that is not JSON to invalid_response', async () => {
    const transport = fakeTransport(() => reply(200, '<html>proxy error</html>'));
    const error = await failureOf(clientWith(transport).request(ME, { schema: MeSchema }));
    expect(error.kind).toBe('invalid_response');
  });

  it('maps a zod failure to invalid_response with paths, not values, in the cause', async () => {
    const transport = fakeTransport(() => jsonReply(200, { id: 42, name: 'private words' }));
    const error = await failureOf(clientWith(transport).request(ME, { schema: MeSchema }));
    expect(error.kind).toBe('invalid_response');
    expect(String((error.cause as Error).message)).toBe('id: invalid_type');
    expect(String((error.cause as Error).message)).not.toContain('private words');
  });
});

describe('status → kind', () => {
  it.each([
    [401, 'auth'],
    [403, 'forbidden'],
    [404, 'not_found'],
    [409, 'conflict'],
    [500, 'server'],
    [502, 'server'],
    [503, 'server'],
    [400, 'server'],
    [422, 'server'],
    [429, 'limit'],
  ] as const)('%i → %s', async (status, kind) => {
    const transport = fakeTransport(() => jsonReply(status, { detail: 'nope' }));
    const error = await failureOf(clientWith(transport).request(ME, { schema: MeSchema }));
    expect(error.kind).toBe(kind);
    expect(error.status).toBe(status);
  });

  it("reads a 429's Retry-After against the client's own clock, never the phone's", async () => {
    const now = Date.UTC(2026, 10, 15, 12, 0, 0);
    const transport = fakeTransport(() => reply(429, '', { 'Retry-After': '150' }));
    const error = await failureOf(
      clientWith(transport, { now: () => now }).request(ME, { schema: MeSchema }),
    );
    expect(error).toMatchObject({ kind: 'limit', retryAfterSeconds: 150, retryAt: now + 150_000 });
    expect(userMessage(error)).toBe(
      "You've reached a limit for now. Try again in about 3 minutes.",
    );
    const dated = fakeTransport(() =>
      reply(429, '', { 'Retry-After': 'Sun, 15 Nov 2026 12:00:20 GMT' }),
    );
    const soon = await failureOf(clientWith(dated, { now: () => now }).request(ME));
    expect(soon.retryAt).toBe(now + 20_000);
  });

  it('keeps the 409 pending_invitation code and message as the server sent them', async () => {
    const detail = {
      code: 'pending_invitation',
      redirect: '/accept-invitation?token=tok_1',
      token: 'tok_1',
      message: 'Accept your pending invitation before continuing.',
    };
    const transport = fakeTransport(() => jsonReply(409, { detail }));
    const error = await failureOf(clientWith(transport).request(ME, { schema: MeSchema }));
    expect(error).toMatchObject({
      kind: 'conflict',
      status: 409,
      code: 'pending_invitation',
      serverMessage: 'Accept your pending invitation before continuing.',
    });
    expect(userMessage(error)).toBe('Accept your pending invitation before continuing.');
  });

  it('still maps the status when the error body cannot be read', async () => {
    const transport = fakeTransport(() => ({
      status: 503,
      bytes: () => Promise.reject(new Error('socket closed')),
      chunks: async function* () {},
      header: () => null,
    }));
    expect((await failureOf(clientWith(transport).request(ME))).kind).toBe('server');
  });
});

describe('onAuthExpired', () => {
  it('is called once for concurrent 401s on the same token', async () => {
    const onAuthExpired = vi.fn();
    const transport = fakeTransport(() => jsonReply(401, { detail: 'Invalid token' }));
    const client = clientWith(transport, { onAuthExpired });
    const results = await Promise.allSettled([
      client.request(ME),
      client.request(ME),
      client.request(ME),
    ]);
    expect(results.every((result) => result.status === 'rejected')).toBe(true);
    expect(onAuthExpired).toHaveBeenCalledTimes(1);
  });

  it('is called again when a new token (signed in again) expires', async () => {
    const onAuthExpired = vi.fn();
    let token = 'first.token';
    const transport = fakeTransport(() => reply(401));
    const client = clientWith(transport, { onAuthExpired, getToken: async () => token });
    await client.request(ME).catch(() => undefined);
    token = 'second.token';
    await client.request(ME).catch(() => undefined);
    expect(onAuthExpired).toHaveBeenCalledTimes(2);
  });

  it('is handed the 401 as an ApiError, its detail code kept', async () => {
    const onAuthExpired = vi.fn();
    const transport = fakeTransport(() => jsonReply(401, { detail: { code: 'device_revoked' } }));
    const failure = await failureOf(clientWith(transport, { onAuthExpired }).request(ME));
    expect(onAuthExpired).toHaveBeenCalledTimes(1);
    const handed: unknown = onAuthExpired.mock.calls[0]?.[0];
    expect(handed).toBe(failure);
    expect(failure).toMatchObject({ kind: 'auth', status: 401, code: 'device_revoked' });
  });

  it('is not called for a 403', async () => {
    const onAuthExpired = vi.fn();
    const transport = fakeTransport(() => reply(403));
    await clientWith(transport, { onAuthExpired })
      .request(ME)
      .catch(() => undefined);
    expect(onAuthExpired).not.toHaveBeenCalled();
  });
});

describe('network, timeout and abort', () => {
  it('maps a transport failure to network', async () => {
    const transport = fakeTransport(() => Promise.reject(new TypeError('Network request failed')));
    const error = await failureOf(clientWith(transport).request(ME));
    expect(error.kind).toBe('network');
    expect(error.cause).toBeInstanceOf(TypeError);
  });

  it('maps a timeout to network and aborts the request', async () => {
    const transport = fakeTransport(hangUntilAborted);
    const error = await failureOf(clientWith(transport, { timeoutMs: 5 }).request(ME));
    expect(error.kind).toBe('network');
    expect(String((error.cause as Error).message)).toContain('no answer within 5 ms');
    expect(transport.calls[0]?.signal.aborted).toBe(true);
  });

  it('tells a server that did not answer in time from a connection that failed', async () => {
    const slow = clientWith(fakeTransport(hangUntilAborted), { timeoutMs: 5 });
    expect(isNoAnswer(await failureOf(slow.request(ME)))).toBe(true);
    const down = fakeTransport(() => Promise.reject(new TypeError('Network request failed')));
    expect(isNoAnswer(await failureOf(clientWith(down).request(ME)))).toBe(false);
    expect(isNoAnswer(new Error('no answer within 5 ms'))).toBe(false);
  });

  it("rejects with an AbortError, not an ApiError, on the caller's abort", async () => {
    const transport = fakeTransport(hangUntilAborted);
    const controller = new AbortController();
    const pending = clientWith(transport).request(ME, { signal: controller.signal });
    controller.abort();
    const error = await pending.catch((caught: unknown) => caught);
    expect(isAbortError(error)).toBe(true);
    expect(error).not.toBeInstanceOf(ApiError);
  });

  it('aborts at once when the signal is already aborted', async () => {
    const transport = fakeTransport(hangUntilAborted);
    const controller = new AbortController();
    controller.abort();
    const error = await clientWith(transport)
      .request(ME, { signal: controller.signal })
      .catch((caught: unknown) => caught);
    expect(isAbortError(error)).toBe(true);
  });
});

describe('stream', () => {
  it('opens through transport.stream and can still read the body whole', async () => {
    const transport = fakeTransport(() => reply(200, 'whole body'));
    const response = await clientWith(transport).stream({ method: 'GET', path: '/api/x' });
    expect(response.status).toBe(200);
    expect(new TextDecoder().decode(await response.bytes(WHOLE_BODY_CAP))).toBe('whole body');
  });
});

describe('403 consent_required sends the person back through the gate', () => {
  const refusal = (code: string) =>
    jsonReply(403, { error: { code, message: 'for the log', requestId: 'r-1' } });

  it('tells onConsentRequired from a call and from a stream, and still rejects', async () => {
    const onConsentRequired = vi.fn();
    const transport = fakeTransport(() => refusal('consent_required'));
    const client = clientWith(transport, { onConsentRequired });
    const error = await failureOf(client.request(ME));
    expect(error).toMatchObject({ status: 403, code: 'consent_required' });
    await failureOf(client.stream({ method: 'POST', path: '/v1/pint' }));
    expect(onConsentRequired).toHaveBeenCalledTimes(2);
  });

  it('another 403, or no listener, tells nothing', async () => {
    const onConsentRequired = vi.fn();
    await failureOf(
      clientWith(
        fakeTransport(() => refusal('owner_only')),
        { onConsentRequired },
      ).request(ME),
    );
    expect(onConsentRequired).not.toHaveBeenCalled();
    const error = await failureOf(
      clientWith(fakeTransport(() => refusal('consent_required'))).request(ME),
    );
    expect(error.code).toBe('consent_required');
  });
});
