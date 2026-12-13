// The limit on refused sign-ins in front of /v1, through the real app: under it, at it (429 with
// Retry-After), a verifying token let through while the address is full, only 401s counted, the
// window ending, IPv6 by its /64, and how it shares the key-id limit with the sign-in check.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { MESSAGES } from '../strings.js';
import { bearer, errorOf, harness, type Harness } from './support/harness.js';
import { testDb, type TestDb } from './support/pglite-db.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const HOME = '203.0.113.7';
const TWO_A_MINUTE = { refusalsPerWindow: 2, refusalWindowMs: 60_000 };

const me = (h: Harness, token: string | null, remoteAddress = HOME) =>
  h.request({ method: 'GET', url: '/v1/me', remoteAddress, ...(token === null ? {} : { headers: bearer(token) }) });

async function fill(h: Harness, remoteAddress = HOME): Promise<void> {
  for (let i = 0; i < TWO_A_MINUTE.refusalsPerWindow; i += 1) {
    expect((await me(h, h.clerk.forged(), remoteAddress)).statusCode).toBe(401);
  }
}

describe('the limit on refused sign-ins', () => {
  it('answers 401 under the limit, then 429 limit_reached with Retry-After once the address is full', async () => {
    const h = await harness(db, { tuning: TWO_A_MINUTE });
    await fill(h);
    const held = await me(h, h.clerk.forged());
    expect(held.statusCode).toBe(429);
    expect(held.headers['retry-after']).toBe('60');
    expect(errorOf(held)).toEqual({ code: 'limit_reached', message: MESSAGES.tooManySignInTries, requestId: 'req-3' });
    expect((await me(h, null)).statusCode).toBe(429); // no token at all is held back too
    const line = h.logs.find((entry) => entry.includes('"call":"refusals"'));
    expect(line).toContain('"requestId":"req-3"');
    expect(h.logs.join('\n')).not.toContain(HOME);
  });

  it('lets a verifying token through while the address is full, checking it once', async () => {
    const h = await harness(db, { tuning: TWO_A_MINUTE });
    const person = h.clerk.signUp();
    await fill(h);
    const before = h.clerk.calls();
    const answer = await me(h, person.token);
    expect(answer.statusCode).toBe(200);
    expect(h.clerk.calls()).toBe(before + 1);
  });

  it('counts only 401s: 200s and 404s from the address count nothing', async () => {
    const h = await harness(db, { tuning: TWO_A_MINUTE });
    const person = h.clerk.signUp();
    for (let i = 0; i < 5; i += 1) {
      expect((await me(h, person.token)).statusCode).toBe(200);
      expect((await h.request({ method: 'GET', url: '/v1/nothing', remoteAddress: HOME, headers: bearer(person.token) })).statusCode).toBe(404);
    }
    await fill(h);
    expect((await me(h, h.clerk.forged())).statusCode).toBe(429);
  });

  it('opens again when the window ends', async () => {
    const h = await harness(db, { tuning: TWO_A_MINUTE });
    await fill(h);
    h.clock.now = new Date(h.clock.now.getTime() + 59_000);
    const nearly = await me(h, h.clerk.forged());
    expect(nearly.statusCode).toBe(429);
    expect(nearly.headers['retry-after']).toBe('1');
    h.clock.now = new Date(h.clock.now.getTime() + 1000);
    expect((await me(h, h.clerk.forged())).statusCode).toBe(401);
  });

  it('counts an IPv6 address by its /64, and holds back no other address', async () => {
    const h = await harness(db, { tuning: TWO_A_MINUTE });
    await fill(h, '2001:db8:1:2::1');
    expect((await me(h, h.clerk.forged(), '2001:db8:1:2:ffff::9')).statusCode).toBe(429);
    expect((await me(h, h.clerk.forged(), '2001:db8:1:3::1')).statusCode).toBe(401);
    expect((await me(h, h.clerk.forged(), '198.51.100.1')).statusCode).toBe(401);
  });

  it('spends one key-id unit per request at most, and answers a server error, never 401 or 429, once they are spent', async () => {
    const h = await harness(db, { tuning: TWO_A_MINUTE, keyIdLimits: { inAll: 3 } });
    const person = h.clerk.signUp();
    expect((await me(h, person.token)).statusCode).toBe(200); // the application's key id: known from now on (1 unit)
    await fill(h); // forged with the known key id: checked locally, no unit spent
    const before = h.clerk.calls();
    expect((await me(h, h.clerk.forged('made_up_1'))).statusCode).toBe(429); // unit 2, checked once
    expect(h.clerk.calls()).toBe(before + 1);
    expect((await me(h, h.clerk.forged('made_up_2'))).statusCode).toBe(429); // unit 3
    const spent = await me(h, h.clerk.forged('made_up_3'));
    expect(spent.statusCode).toBe(502);
    expect(errorOf(spent).code).toBe('server_error');
    expect(h.clerk.calls()).toBe(before + 2); // not asked
    expect((await me(h, person.token)).statusCode).toBe(200); // a real person is never held back
  });
});

describe('a genuine token that has just expired, from a full address', () => {
  const MINUTE = 60_000;
  const later = (h: Harness, ms: number): void => {
    h.clock.now = new Date(h.clock.now.getTime() + ms);
  };
  /** Fills the address with refusals that carry no token, so no key-id unit is spent. */
  async function fillWithoutTokens(h: Harness): Promise<void> {
    for (let i = 0; i < TWO_A_MINUTE.refusalsPerWindow; i += 1) expect((await me(h, null)).statusCode).toBe(401);
  }

  it('goes on to its 401, which the app answers with a fresh token, checked twice and never a third time', async () => {
    const h = await harness(db, { tuning: TWO_A_MINUTE });
    const person = h.clerk.signUpExpiring(h.clock.now.getTime() + MINUTE);
    later(h, 2 * MINUTE);
    await fillWithoutTokens(h);
    const before = h.clerk.calls();
    const answer = await me(h, person.token);
    expect(answer.statusCode).toBe(401);
    expect(errorOf(answer).code).toBe('unauthorized');
    expect(h.clerk.calls()).toBe(before + 2); // refused as expired, then signedRecently
    expect(h.logs.some((line) => line.includes('"kind":"token-expired"'))).toBe(true);
  });

  it('is held back (429) once it expired longer ago than the grace', async () => {
    const h = await harness(db, { tuning: TWO_A_MINUTE });
    const person = h.clerk.signUpExpiring(h.clock.now.getTime() + MINUTE);
    later(h, 2 * 60 * MINUTE);
    await fillWithoutTokens(h);
    expect((await me(h, person.token)).statusCode).toBe(429);
  });

  it('is held back (429) when it only claims to be expired: the signature must verify', async () => {
    const h = await harness(db, { tuning: TWO_A_MINUTE });
    const forged = h.clerk.forged(undefined, h.clock.now.getTime() + MINUTE);
    later(h, 2 * MINUTE);
    await fillWithoutTokens(h);
    expect((await me(h, forged)).statusCode).toBe(429);
  });

  it('spends one key-id unit in all, and an expiry never makes its key id known', async () => {
    const h = await harness(db, { tuning: TWO_A_MINUTE, keyIdLimits: { inAll: 1 } });
    const person = h.clerk.signUpExpiring(h.clock.now.getTime() + MINUTE);
    later(h, 2 * MINUTE);
    await fillWithoutTokens(h);
    expect((await me(h, person.token)).statusCode).toBe(401); // the one unit, for both checks
    expect((await me(h, person.token)).statusCode).toBe(502); // still unknown, and the unit is gone
  });

  it('spends nothing when its key id is already known', async () => {
    const h = await harness(db, { tuning: TWO_A_MINUTE, keyIdLimits: { inAll: 1 } });
    expect((await me(h, h.clerk.signUp().token)).statusCode).toBe(200); // the one unit: known from here
    const person = h.clerk.signUpExpiring(h.clock.now.getTime() + MINUTE);
    later(h, 2 * MINUTE);
    await fillWithoutTokens(h);
    expect((await me(h, person.token)).statusCode).toBe(401);
    expect((await me(h, person.token)).statusCode).toBe(401);
  });
});
