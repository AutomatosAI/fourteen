// The Automatos client against a fake fetch: the exact request core's consent route takes, the one
// answer it accepts, and every failure as an AutomatosError of a fixed kind that never carries the
// key or a word of what Automatos sent.

import { describe, expect, it } from 'vitest';

import type { PersonId } from '../../people/ids.js';
import { AutomatosError, createAutomatos, DEFAULT_TIMEOUT_MS, type FetchLike } from '../index.js';
import { fakeCore, hangs, json, type Responder } from './support/fake-core.js';

const KEY = ['ak', 'srv', 'e'.repeat(64)].join('_');
const PERSON = 'fourteen:AbCdEfGhIjKlMnOpQrStUvWx' as PersonId;

function client(responder?: Responder, overrides: { apiUrl?: string; timeoutMs?: number } = {}) {
  const core = fakeCore();
  if (responder !== undefined) core.answerWith(responder);
  const automatos = createAutomatos({
    apiUrl: overrides.apiUrl ?? 'https://api.automatos.test',
    serverKey: KEY,
    retentionDays: 365,
    fetch: core.fetch,
    timeoutMs: overrides.timeoutMs ?? 50,
  });
  return { core, automatos };
}

async function failureOf(promise: Promise<unknown>): Promise<AutomatosError> {
  const error: unknown = await promise.then(
    () => null,
    (thrown: unknown) => thrown,
  );
  expect(error).toBeInstanceOf(AutomatosError);
  const failure = error as AutomatosError;
  expect(failure.message).not.toContain(KEY);
  expect(JSON.stringify(failure)).not.toContain(KEY);
  return failure;
}

describe('recordConsent', () => {
  it('sends the consent route exactly: PUT, the encoded id, the key as a bearer, consent and retention', async () => {
    const { core, automatos } = client();
    await automatos.recordConsent(PERSON);
    expect(core.calls()).toEqual([
      {
        url: 'https://api.automatos.test/api/memory/end-users/fourteen%3AAbCdEfGhIjKlMnOpQrStUvWx',
        method: 'PUT',
        headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/json', accept: 'application/json' },
        body: { consent: true, retention_days: 365 },
        redirect: 'error',
      },
    ]);
  });

  it('joins an address given with a trailing slash without doubling it', async () => {
    const { core, automatos } = client(undefined, { apiUrl: 'https://api.automatos.test/' });
    await automatos.recordConsent(PERSON);
    expect(core.calls()[0]?.url.startsWith('https://api.automatos.test/api/memory/')).toBe(true);
  });

  it.each([401, 403, 404, 409, 422, 429, 500, 503])('turns a %i into a refusal with its status', async (status) => {
    const { automatos } = client(() => Promise.resolve(json(status, { detail: `MARK-UPSTREAM ${KEY}` })));
    const failure = await failureOf(automatos.recordConsent(PERSON));
    expect(failure).toMatchObject({ kind: 'refused', status });
    expect(failure.message).not.toContain('MARK-UPSTREAM');
  });

  it.each([
    ['another end user', () => json(200, { end_user_id: 'fourteen:someone-else' })],
    ['no end user', () => json(200, { retention_days: 365 })],
    ['not JSON', () => new Response('<html>MARK-UPSTREAM</html>', { status: 200 })],
    ['far too long', () => new Response(`{"end_user_id":"${PERSON}","pad":"${'x'.repeat(20_000)}"}`, { status: 200 })],
  ])('refuses a 200 with %s as unreadable', async (_what, answer) => {
    const { automatos } = client(() => Promise.resolve(answer()));
    const failure = await failureOf(automatos.recordConsent(PERSON));
    expect(failure).toMatchObject({ kind: 'unreadable', status: 200 });
  });

  it('gives up at the time limit, as a timeout', async () => {
    const { automatos } = client(hangs, { timeoutMs: 20 });
    const failure = await failureOf(automatos.recordConsent(PERSON));
    expect(failure).toMatchObject({ kind: 'timeout', status: null });
    expect(failure.ms).toBeGreaterThanOrEqual(0);
  });

  it('times out a body that never finishes, too', async () => {
    const slowBody: Responder = (_call, signal) => {
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          signal?.addEventListener('abort', () => controller.error(signal.reason), { once: true });
        },
      });
      return Promise.resolve(new Response(stream, { status: 200 }));
    };
    const { automatos } = client(slowBody, { timeoutMs: 20 });
    expect(await failureOf(automatos.recordConsent(PERSON))).toMatchObject({ kind: 'timeout', status: 200 });
  });

  it('turns a failed fetch (no connection, a refused redirect) into a network failure', async () => {
    const { automatos } = client(() => Promise.reject(new TypeError(`fetch failed MARK-UPSTREAM ${KEY}`)));
    const failure = await failureOf(automatos.recordConsent(PERSON));
    expect(failure).toMatchObject({ kind: 'network', status: null });
    expect(failure.message).not.toContain('MARK-UPSTREAM');
  });

  it('uses the global fetch and a ten-second limit when given none', () => {
    const automatos = createAutomatos({ apiUrl: 'https://automatos.invalid', serverKey: KEY, retentionDays: 1 });
    expect(typeof automatos.recordConsent).toBe('function');
    expect(DEFAULT_TIMEOUT_MS).toBe(10_000);
  });

  it('cancels a refusal body it never reads', async () => {
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({
      cancel() {
        cancelled = true;
      },
    });
    const fetch: FetchLike = () => Promise.resolve(new Response(body, { status: 503 }));
    const automatos = createAutomatos({ apiUrl: 'https://a.test', serverKey: KEY, retentionDays: 1, fetch });
    await failureOf(automatos.recordConsent(PERSON));
    expect(cancelled).toBe(true);
  });
});
