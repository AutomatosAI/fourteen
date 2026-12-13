// The sign-in check on a signed-in route (GET /v1/me), through the real app and the real Clerk
// adapter around a fake verifyToken: no token, a bad token, a wrong authorized party, the limit on
// unknown key ids (a server error, never a 401), Clerk's keys not loading, and a good token.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { PAUSE_AFTER_FAULT_MS } from '../clerk/index.js';
import { MESSAGES } from '../strings.js';
import { APP_ORIGIN, bearer, errorOf, harness } from './support/harness.js';
import { testDb, type TestDb } from './support/pglite-db.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const ME = '/v1/me';

describe('signing in on GET /v1/me', () => {
  it('refuses a request with no token: 401 unauthorized in the envelope, with WWW-Authenticate', async () => {
    const h = await harness(db);
    const answer = await h.request({ method: 'GET', url: ME });
    expect(answer.statusCode).toBe(401);
    expect(answer.headers['www-authenticate']).toBe('Bearer');
    expect(errorOf(answer)).toEqual({ code: 'unauthorized', message: MESSAGES.unauthorized, requestId: 'req-1' });
    expect(h.clerk.calls()).toBe(0);
  });

  it('refuses a header that is not a bearer JWT, without asking Clerk', async () => {
    const h = await harness(db);
    const headers = ['Basic abc', 'Bearer', 'Bearer not-a-jwt', `Bearer ${'a'.repeat(9000)}.b.c`, 'Bearer a.b.c'];
    for (const authorization of headers) {
      const answer = await h.request({ method: 'GET', url: ME, headers: { authorization } });
      expect(answer.statusCode).toBe(401);
    }
    expect(h.clerk.calls()).toBe(0); // 'a.b.c' is JWT-shaped but unreadable: refused before verifyToken
  });

  it('refuses a token Clerk did not sign: 401', async () => {
    const h = await harness(db);
    const answer = await h.request({ method: 'GET', url: ME, headers: bearer(h.clerk.forged()) });
    expect(answer.statusCode).toBe(401);
    expect(errorOf(answer).code).toBe('unauthorized');
  });

  it('with authorized parties: refuses a token from another party, takes a listed one', async () => {
    const h = await harness(db, { authorizedParties: [APP_ORIGIN] });
    const other = h.clerk.signUp({ azp: 'https://elsewhere.test' });
    const refused = await h.request({ method: 'GET', url: ME, headers: bearer(other.token) });
    expect(refused.statusCode).toBe(401);
    expect(h.logs.some((line) => line.includes('token-invalid-authorized-parties'))).toBe(true);
    const ours = h.clerk.signUp({ azp: APP_ORIGIN });
    expect((await h.request({ method: 'GET', url: ME, headers: bearer(ours.token) })).statusCode).toBe(200);
  });

  it('lets only a few unknown key ids a minute reach Clerk: past that a server error, never a 401', async () => {
    const h = await harness(db, { keyIdLimits: { inAll: 2 } });
    const statuses: number[] = [];
    for (const kid of ['made_up_1', 'made_up_2', 'made_up_3', 'made_up_4']) {
      statuses.push((await h.request({ method: 'GET', url: ME, headers: bearer(h.clerk.forged(kid)) })).statusCode);
    }
    expect(statuses).toEqual([401, 401, 502, 502]);
    expect(h.clerk.calls()).toBe(2);
    const held = await h.request({ method: 'GET', url: ME, headers: bearer(h.clerk.forged('made_up_5')) });
    expect(errorOf(held)).toMatchObject({ code: 'server_error', message: MESSAGES.signInUnavailable });
    expect(h.logs.some((line) => line.includes('"kind":"key-id-limit"'))).toBe(true);
  });

  it('still lets a good token through while unknown key ids are held back', async () => {
    const h = await harness(db, { keyIdLimits: { inAll: 1 } });
    const person = h.clerk.signUp();
    expect((await h.request({ method: 'GET', url: ME, headers: bearer(person.token) })).statusCode).toBe(200);
    await h.request({ method: 'GET', url: ME, headers: bearer(h.clerk.forged('made_up_1')) });
    expect((await h.request({ method: 'GET', url: ME, headers: bearer(h.clerk.forged('made_up_2')) })).statusCode).toBe(502);
    expect((await h.request({ method: 'GET', url: ME, headers: bearer(person.token) })).statusCode).toBe(200);
  });

  it('opens the limit again after a minute', async () => {
    const h = await harness(db, { keyIdLimits: { inAll: 1 } });
    await h.request({ method: 'GET', url: ME, headers: bearer(h.clerk.forged('made_up_1')) });
    expect((await h.request({ method: 'GET', url: ME, headers: bearer(h.clerk.forged('made_up_2')) })).statusCode).toBe(502);
    h.clock.now = new Date(h.clock.now.getTime() + 60_000);
    expect((await h.request({ method: 'GET', url: ME, headers: bearer(h.clerk.forged('made_up_3')) })).statusCode).toBe(401);
  });

  it("answers a server error, never a 401, when Clerk's keys cannot be loaded", async () => {
    const h = await harness(db);
    const person = h.clerk.signUp();
    h.clerk.failNextWithKeysDown();
    const answer = await h.request({ method: 'GET', url: ME, headers: bearer(person.token) });
    expect(answer.statusCode).toBe(502);
    expect(errorOf(answer).code).toBe('server_error');
  });

  it('takes a good token and answers the person', async () => {
    const h = await harness(db);
    const person = h.clerk.signUp();
    const answer = await h.request({ method: 'GET', url: ME, headers: bearer(person.token) });
    expect(answer.statusCode).toBe(200);
    expect(answer.json<{ id: string }>().id).toMatch(/^fourteen:/);
  });
});

describe('the key-id limit per address, the pause, and session tokens only', () => {
  const asFrom = (h: Awaited<ReturnType<typeof harness>>, token: string, remoteAddress: string) =>
    h.request({ method: 'GET', url: ME, headers: bearer(token), remoteAddress });

  it("does not let one address spend another's units", async () => {
    const h = await harness(db, { keyIdLimits: { perAddress: 2, inAll: 100 } });
    const statuses: number[] = [];
    for (const kid of ['made_up_1', 'made_up_2', 'made_up_3']) {
      statuses.push((await asFrom(h, h.clerk.forged(kid), '203.0.113.7')).statusCode);
    }
    expect(statuses).toEqual([401, 401, 502]);
    expect((await asFrom(h, h.clerk.forged('made_up_4'), '198.51.100.1')).statusCode).toBe(401);
  });

  it('holds the ceiling across many addresses', async () => {
    const h = await harness(db, { keyIdLimits: { perAddress: 2, inAll: 3 } });
    const statuses: number[] = [];
    for (let i = 0; i < 4; i += 1) {
      statuses.push((await asFrom(h, h.clerk.forged(`made_up_${i}`), `10.0.0.${i + 1}`)).statusCode);
    }
    expect(statuses).toEqual([401, 401, 401, 502]);
  });

  it('lets a known key id through from any address, spent or not', async () => {
    const h = await harness(db, { keyIdLimits: { perAddress: 1, inAll: 1 } });
    const person = h.clerk.signUp();
    expect((await asFrom(h, person.token, '203.0.113.7')).statusCode).toBe(200); // the one unit: known from here
    for (const address of ['203.0.113.7', '198.51.100.1', '10.0.0.9']) {
      expect((await asFrom(h, person.token, address)).statusCode).toBe(200);
    }
  });

  it('pauses after Clerk fails to answer: server errors without a call, then tries again', async () => {
    const h = await harness(db);
    const person = h.clerk.signUp();
    h.clerk.failNextWithKeysDown();
    expect((await asFrom(h, person.token, '203.0.113.7')).statusCode).toBe(502);
    const calls = h.clerk.calls();
    expect((await asFrom(h, person.token, '203.0.113.7')).statusCode).toBe(502);
    expect(h.clerk.calls()).toBe(calls);
    h.clock.now = new Date(h.clock.now.getTime() + PAUSE_AFTER_FAULT_MS);
    expect((await asFrom(h, person.token, '203.0.113.7')).statusCode).toBe(200);
  });

  it('refuses a token with no session id, or a pending session: 401', async () => {
    const h = await harness(db);
    for (const options of [{ sid: null }, { sid: '' }, { sts: 'pending' }]) {
      const answer = await asFrom(h, h.clerk.signUp(options).token, '203.0.113.7');
      expect(answer.statusCode).toBe(401);
    }
    expect((await asFrom(h, h.clerk.signUp({ sts: 'active' }).token, '203.0.113.7')).statusCode).toBe(200);
  });

  it('refuses a prototype-name kid with 401, counted by the refusal limit, and spends no unit', async () => {
    const h = await harness(db, { keyIdLimits: { perAddress: 1, inAll: 1 }, tuning: { refusalsPerWindow: 2 } });
    for (const kid of ['constructor', '__proto__']) {
      expect((await asFrom(h, h.clerk.forged(kid), '203.0.113.7')).statusCode).toBe(401);
    }
    expect(h.clerk.calls()).toBe(0);
    expect((await asFrom(h, h.clerk.forged('toString'), '203.0.113.7')).statusCode).toBe(429); // the address is full
    expect((await asFrom(h, h.clerk.forged('made_up'), '198.51.100.1')).statusCode).toBe(401); // the unit is still there
  });
});
