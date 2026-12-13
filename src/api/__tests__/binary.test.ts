// The client's binary(): a body that is not JSON (here an audio file) read whole as bytes with its
// headers, through the same bearer, error taxonomy, timeout and abort as every other call. The
// template's launch client, which reported a 403 to the session's refusals, went with its
// workspace session.

import { describe, expect, it } from 'vitest';

import { createApiClient, type ApiClientOptions } from '../client';
import { BINARY_MAX_BYTES } from '../config';
import { ApiError, isAbortError } from '../errors';
import type { Route } from '../routes';
import {
  SERVER,
  bytesReply,
  fakeTransport,
  hangUntilAborted,
  jsonReply,
  reply,
  type FakeTransport,
} from './fake-transport';

const SPEECH: Route = { method: 'POST', path: '/v1/speech' };
const TOKEN = 'jwt.token.value';
const MP3 = new Uint8Array([0x49, 0x44, 0x33, 0x04, 0x00]);

function clientWith(transport: FakeTransport, overrides: Partial<ApiClientOptions> = {}) {
  return createApiClient({
    server: SERVER,
    getToken: async () => TOKEN,
    transport,
    ...overrides,
  });
}

describe('binary', () => {
  it('posts JSON through transport.binary with the bearer', async () => {
    const transport = fakeTransport(() => bytesReply(200, MP3, { 'X-Track-Id': 'track-1' }));
    const body = await clientWith(transport).binary(SPEECH, { body: { text: 'Hi.' } });
    expect([...body.bytes]).toEqual([...MP3]);
    expect(body.header('x-track-id')).toBe('track-1');
    expect(body.header('Content-Type')).toBeNull();
    const sent = transport.calls[0];
    expect(sent?.url).toBe(`${SERVER.apiUrl}/v1/speech`);
    expect(sent?.url).not.toContain(TOKEN);
    expect(sent?.method).toBe('POST');
    expect(sent?.body).toBe('{"text":"Hi."}');
    expect(sent?.headers).toMatchObject({
      Authorization: `Bearer ${TOKEN}`,
      'Content-Type': 'application/json',
    });
  });

  it('maps a refusal to the taxonomy with the code beside its detail', async () => {
    const transport = fakeTransport(() =>
      jsonReply(429, { code: 'tts_busy', detail: 'The voice is busy.' }),
    );
    const error = await clientWith(transport)
      .binary(SPEECH)
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ kind: 'limit', status: 429, code: 'tts_busy' });
    expect(String((error as Error).message)).not.toContain(TOKEN);
  });

  it('gives up after its own timeout as a network error, aborting the request', async () => {
    const transport = fakeTransport(hangUntilAborted);
    const error = await clientWith(transport, { timeoutMs: 60_000 })
      .binary(SPEECH, { timeoutMs: 5 })
      .catch((caught: unknown) => caught);
    expect(error).toMatchObject({ kind: 'network' });
    expect(String(((error as ApiError).cause as Error).message)).toContain('within 5 ms');
    expect(transport.calls[0]?.signal.aborted).toBe(true);
  });

  it("rejects with an AbortError on the caller's abort", async () => {
    const transport = fakeTransport(hangUntilAborted);
    const controller = new AbortController();
    const pending = clientWith(transport).binary(SPEECH, { signal: controller.signal });
    controller.abort();
    const error = await pending.catch((caught: unknown) => caught);
    expect(isAbortError(error)).toBe(true);
  });

  it('refuses a body over its cap as invalid_response, reading no further', async () => {
    const big = new Uint8Array(BINARY_MAX_BYTES + 1);
    const over = await clientWith(fakeTransport(() => bytesReply(200, big)))
      .binary(SPEECH)
      .catch((caught: unknown) => caught);
    expect(over).toMatchObject({ kind: 'invalid_response' });
    const declared = await clientWith(
      fakeTransport(() => bytesReply(200, MP3, { 'Content-Length': '999' })),
    )
      .binary(SPEECH, { maxBytes: 10 })
      .catch((caught: unknown) => caught);
    expect(declared).toMatchObject({ kind: 'invalid_response' });
    const fits = await clientWith(fakeTransport(() => bytesReply(200, MP3))).binary(SPEECH, {
      maxBytes: MP3.byteLength,
    });
    expect([...fits.bytes]).toEqual([...MP3]);
  });

  it('reads a body without bytes of its own as its text, for the fakes', async () => {
    const body = await clientWith(fakeTransport(() => reply(200, 'ab'))).binary(SPEECH);
    expect([...body.bytes]).toEqual([0x61, 0x62]);
  });
});
