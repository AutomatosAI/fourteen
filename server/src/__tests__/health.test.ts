// GET /healthz and GET /readyz: no sign-in, the database checked by /readyz only, and the
// per-address limit on both.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createStore, type Store } from '../people/store.js';
import { commitOf } from '../routes/health.js';
import { MESSAGES } from '../strings.js';
import { errorOf, harness } from './support/harness.js';
import { testDb, type TestDb } from './support/pglite-db.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

describe('health', () => {
  it('GET /healthz is 200 with no sign-in', async () => {
    const h = await harness(db);
    const answer = await h.request({ method: 'GET', url: '/healthz' });
    expect(answer.statusCode).toBe(200);
    expect(answer.json()).toEqual({ status: 'ok', commit: null });
    expect(h.clerk.calls()).toBe(0);
  });

  it('GET /healthz says the running commit when the host gave one', async () => {
    const sha = 'a'.repeat(40);
    const h = await harness(db, { commit: sha });
    expect((await h.request({ method: 'GET', url: '/healthz' })).json()).toEqual({ status: 'ok', commit: sha });
  });

  it('the running commit is read only when it looks like a commit', () => {
    const sha = '0123456789abcdef0123456789abcdef01234567';
    expect(commitOf(sha)).toBe(sha);
    expect(commitOf(undefined)).toBeNull();
    expect(commitOf('')).toBeNull();
    expect(commitOf(sha.slice(0, 7))).toBeNull();
    expect(commitOf(sha.toUpperCase())).toBeNull();
    expect(commitOf(`${sha}\n`)).toBeNull();
    expect(commitOf('main')).toBeNull();
  });

  it('GET /readyz is 200 when the database answers', async () => {
    const h = await harness(db);
    const answer = await h.request({ method: 'GET', url: '/readyz' });
    expect(answer.statusCode).toBe(200);
    expect(answer.json()).toEqual({ status: 'ready' });
  });

  it('GET /readyz is 503 not_ready in the envelope when it does not, and logs the class only', async () => {
    const real = createStore(db);
    const down: Store = { ...real, ping: () => Promise.reject(new Error('MARK-DB connection to 10.0.0.1 refused')) };
    const h = await harness(db, { store: down });
    const answer = await h.request({ method: 'GET', url: '/readyz' });
    expect(answer.statusCode).toBe(503);
    expect(errorOf(answer)).toMatchObject({ code: 'not_ready', message: MESSAGES.notReady });
    expect(h.logs.join('\n')).not.toContain('MARK-DB');
    expect(h.logs.some((line) => line.includes('"event":"database.fault"') && line.includes('"kind":"Error"'))).toBe(true);
  });

  it('limits each address on the open routes: 429 limit_reached until the window ends', async () => {
    const h = await harness(db, { tuning: { addressPerWindow: 2, addressWindowMs: 60_000 } });
    const statuses: number[] = [];
    for (const url of ['/healthz', '/readyz', '/healthz']) {
      statuses.push((await h.request({ method: 'GET', url, remoteAddress: '203.0.113.7' })).statusCode);
    }
    expect(statuses).toEqual([200, 200, 429]);
    const over = await h.request({ method: 'GET', url: '/healthz', remoteAddress: '203.0.113.7' });
    expect(over.headers['retry-after']).toBe('60');
    expect(errorOf(over)).toMatchObject({ code: 'limit_reached', message: MESSAGES.tooManyTries });
    expect((await h.request({ method: 'GET', url: '/healthz', remoteAddress: '198.51.100.1' })).statusCode).toBe(200);
    h.clock.now = new Date(h.clock.now.getTime() + 60_000);
    expect((await h.request({ method: 'GET', url: '/healthz', remoteAddress: '203.0.113.7' })).statusCode).toBe(200);
  });

  it("reads X-Real-IP only when told the server is behind the edge", async () => {
    const forged = { 'x-real-ip': '192.0.2.50' };
    const trusting = await harness(db, { trustRealIp: true, tuning: { addressPerWindow: 1 } });
    await trusting.request({ method: 'GET', url: '/healthz', headers: forged, remoteAddress: '203.0.113.7' });
    const sameReal = await trusting.request({ method: 'GET', url: '/healthz', headers: forged, remoteAddress: '203.0.113.8' });
    expect(sameReal.statusCode).toBe(429);
    const plain = await harness(db, { tuning: { addressPerWindow: 1 } });
    await plain.request({ method: 'GET', url: '/healthz', headers: forged, remoteAddress: '203.0.113.7' });
    const otherSocket = await plain.request({ method: 'GET', url: '/healthz', headers: forged, remoteAddress: '203.0.113.8' });
    expect(otherSocket.statusCode).toBe(200);
  });
});
