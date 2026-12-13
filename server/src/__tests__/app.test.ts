// The app as a whole: no x-powered-by, a request id on every answer, the one error envelope for
// every failure (a 404, a bad body, a fault), and logs that hold ids, counts, status codes and
// timings only: never a token, a header value, a body or a Clerk user id.

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { createConsentStore } from '../consent/store.js';
import { createGroupStore } from '../groups/store.js';
import { createDayStore } from '../days/store.js';
import { createInviteStore } from '../invites/store.js';
import { createStore, type Store } from '../people/store.js';
import { ERROR_CODES, MESSAGES } from '../strings.js';
import { bearer, errorOf, harness } from './support/harness.js';
import { testDb, type TestDb } from './support/pglite-db.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());
afterEach(() => {
  vi.restoreAllMocks();
});

describe('every answer', () => {
  it('has no x-powered-by and carries its own request id', async () => {
    const h = await harness(db);
    const first = await h.request({ method: 'GET', url: '/healthz', headers: { 'x-request-id': 'MARK-CALLER-ID' } });
    const second = await h.request({ method: 'GET', url: '/healthz' });
    expect(first.headers['x-powered-by']).toBeUndefined();
    expect(first.headers['x-request-id']).toBe('req-1');
    expect(second.headers['x-request-id']).toBe('req-2');
  });

  it('makes a random UUID for a request id when none is injected', async () => {
    const { createApp } = await import('../app.js');
    const { createLogger } = await import('../logger.js');
    const inject = (await import('light-my-request')).default;
    const app = createApp({
      store: createStore(db),
      consents: createConsentStore(db),
      groups: createGroupStore(db),
      invites: createInviteStore(db),
      days: createDayStore(db),
      clerk: {
        userOfToken: () => Promise.reject(new Error('not in this test')),
        signedRecently: () => Promise.resolve(false),
      },
      automatos: { recordConsent: () => Promise.reject(new Error('not in this test')) },
      inviteLinkBase: 'https://fourteen.test',
      log: createLogger(() => undefined),
      trustRealIp: false,
      now: () => new Date(),
    });
    const answer = await inject(app, { method: 'GET', url: '/healthz' });
    expect(answer.headers['x-request-id']).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});

describe('the error envelope', () => {
  it('answers an unknown route, or a known one with another method, 404 not_found', async () => {
    const h = await harness(db);
    for (const [method, url] of [['GET', '/nothing'], ['POST', '/v1/me'], ['DELETE', '/healthz']] as const) {
      const answer = await h.request({ method, url });
      expect(answer.statusCode).toBe(404);
      expect(errorOf(answer)).toEqual({
        code: 'not_found',
        message: MESSAGES.notFound,
        requestId: answer.headers['x-request-id'],
      });
    }
  });

  it('answers a body that is not JSON 400 invalid_request, without repeating it', async () => {
    const h = await harness(db);
    const answer = await h.request({
      method: 'POST',
      url: '/v1/me',
      headers: { 'content-type': 'application/json' },
      payload: '{"MARK-BODY": oops',
    });
    expect(answer.statusCode).toBe(400);
    expect(errorOf(answer)).toMatchObject({ code: 'invalid_request', message: MESSAGES.notJson });
    expect(answer.payload).not.toContain('MARK-BODY');
    expect(h.logs.join('\n')).not.toContain('MARK-BODY');
  });

  it('answers a body over the limit 400 invalid_request', async () => {
    const h = await harness(db);
    const answer = await h.request({
      method: 'POST',
      url: '/v1/me',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ text: 'x'.repeat(20_000) }),
    });
    expect(errorOf(answer)).toMatchObject({ code: 'invalid_request', message: MESSAGES.tooLarge });
  });

  it('answers a fault 500 server_error, with no stack or detail in the answer or the log', async () => {
    const real = createStore(db);
    const broken: Store = {
      ...real,
      findOrCreatePerson: () => Promise.reject(new Error('MARK-FAULT at /srv/app/store.ts:12')),
    };
    const h = await harness(db, { store: broken });
    const answer = await h.request({ method: 'GET', url: '/v1/me', headers: bearer(h.clerk.signUp().token) });
    expect(answer.statusCode).toBe(500);
    expect(errorOf(answer)).toEqual({ code: 'server_error', message: MESSAGES.serverError, requestId: 'req-1' });
    expect(answer.payload).not.toContain('MARK-FAULT');
    expect(h.logs.join('\n')).not.toContain('MARK-FAULT');
    expect(h.logs.some((line) => line.includes('"event":"request.failed"'))).toBe(true);
  });

  it('only ever answers a code from the list', async () => {
    const h = await harness(db);
    const answers = await Promise.all([
      h.request({ method: 'GET', url: '/nothing' }),
      h.request({ method: 'GET', url: '/v1/me' }),
    ]);
    for (const answer of answers) expect(ERROR_CODES).toContain(errorOf(answer).code);
  });
});

describe('the logs', () => {
  it('hold no token, header value, body or Clerk user id, and write nothing to the console', async () => {
    const seen: string[] = [];
    for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const) {
      vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
        seen.push(args.map(String).join(' '));
      });
    }
    const h = await harness(db);
    const { token, clerkUserId } = h.clerk.signUp();
    const headers = { ...bearer(token), 'user-agent': 'MARK-HEADER', 'x-request-id': 'MARK-CALLER-ID' };
    await h.request({ method: 'GET', url: '/v1/me?email=MARK-QUERY@example.test', headers });
    await h.request({ method: 'GET', url: '/v1/me', headers: bearer(h.clerk.forged()) });
    await h.request({ method: 'POST', url: '/v1/me', headers, payload: { note: 'MARK-BODY' } });
    const written = h.logs.join('\n');
    for (const secret of [token, clerkUserId, 'MARK-HEADER', 'MARK-CALLER-ID', 'MARK-QUERY', 'MARK-BODY', 'MARK-CLERK-MESSAGE']) {
      expect(written).not.toContain(secret);
    }
    expect(seen).toEqual([]);
    const lines = h.logs.map((line) => JSON.parse(line) as Record<string, unknown>);
    const requests = lines.filter((line) => line.event === 'request');
    expect(requests[0]).toMatchObject({ requestId: 'req-1', method: 'GET', route: '/v1/me', status: 200 });
    expect(typeof requests[0]?.ms).toBe('number');
    expect(requests[2]).toMatchObject({ route: 'unmatched', status: 404 });
  });
});
