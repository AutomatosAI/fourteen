// The guards in front of @clerk/backend (backend.ts, token-shape.ts, pause.ts): a bad key id
// refused before the library, the second check for a just-expired token, and the pause after
// Clerk fails to answer. The library's own behaviour behind the kid guard is pinned here too.

import { verifyToken } from '@clerk/backend';
import { TokenVerificationError } from '@clerk/backend/errors';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createClerk, EXPIRED_GRACE_MS, KEY_ID_LIMIT_REASON, PAUSED_REASON, TOKEN_EXPIRED_REASON, type VerifyToken } from '../backend.js';
import { keyIds } from '../key-ids.js';
import { PAUSE_AFTER_FAULT_MS } from '../pause.js';
import { MAX_KID_CHARS } from '../token-shape.js';
import type { ExpiredToken } from '../types.js';
import { CALLER, clerkKeys, expiredAgo, part, refusalOf, SECRET, theirs, tokenOf, USER } from './support/signed-tokens.js';

afterEach(() => {
  vi.restoreAllMocks();
});

const countingVerifier = () => {
  const calls = { count: 0 };
  const verify: VerifyToken = () => {
    calls.count += 1;
    return Promise.resolve({ sub: USER, sid: 'sess_x' });
  };
  return { calls, verify };
};

describe('a bad key id is refused before the library sees it', () => {
  it("refuses every name on Object.prototype as kid, with no call and no unit", async () => {
    const { calls, verify } = countingVerifier();
    const clerk = createClerk({ secretKey: SECRET, authorizedParties: [], verifyToken: verify, keyIds: keyIds({ perAddress: 1, inAll: 1 }) });
    const names = Object.getOwnPropertyNames(Object.prototype);
    expect(names).toContain('__proto__');
    for (const kid of names) {
      expect(await refusalOf(clerk.userOfToken(expiredAgo(120, theirs.privateKey, kid), CALLER))).toMatchObject({
        kind: 'invalid_token',
        reason: 'kid',
      });
    }
    expect(calls.count).toBe(0);
    expect(await clerk.userOfToken(tokenOf({ sub: USER }, theirs.privateKey, 'made_up'), CALLER)).toBe(USER); // the unit was still there
  });

  it('refuses a missing, empty, non-string or over-long kid', async () => {
    const { calls, verify } = countingVerifier();
    const clerk = createClerk({ secretKey: SECRET, authorizedParties: [], verifyToken: verify });
    const noKid = `${part({ alg: 'RS256', typ: 'JWT' })}.${part({ sub: USER, sid: 'sess_x' })}.c2ln`;
    expect(await refusalOf(clerk.userOfToken(noKid, CALLER))).toMatchObject({ reason: 'kid' });
    for (const kid of ['', 42, null, 'k'.repeat(MAX_KID_CHARS + 1)]) {
      expect(await refusalOf(clerk.userOfToken(tokenOf({ sub: USER }, theirs.privateKey, kid), CALLER))).toMatchObject({ reason: 'kid' });
    }
    expect(calls.count).toBe(0);
    expect(await clerk.userOfToken(tokenOf({ sub: USER }, theirs.privateKey, 'k'.repeat(MAX_KID_CHARS)), CALLER)).toBe(USER);
  });

  it('is needed: the library takes a prototype name as a key it holds and refuses the forged token as expired, not as forged', async () => {
    clerkKeys();
    const thrown: unknown = await verifyToken(expiredAgo(120, theirs.privateKey, 'constructor'), { secretKey: SECRET }).catch(
      (error: unknown) => error,
    );
    expect(thrown).toBeInstanceOf(TokenVerificationError);
    expect((thrown as TokenVerificationError).reason).toBe(TOKEN_EXPIRED_REASON);
  });
});

describe('signedRecently with @clerk/backend: a genuine token, expired at most the grace ago', () => {
  beforeEach(() => {
    clerkKeys();
  });

  /** The handle a refusal as expired carries. */
  async function expiredHandle(clerk: ReturnType<typeof createClerk>, token: string): Promise<ExpiredToken> {
    const refused = await refusalOf(clerk.userOfToken(token, CALLER));
    expect(refused.reason).toBe(TOKEN_EXPIRED_REASON);
    if (refused.expired === null) throw new Error('a refusal as expired carries its handle');
    return refused.expired;
  }

  it('refuses an expired token as token-expired before looking at its signature, so a second check is needed', async () => {
    for (const token of [expiredAgo(120), expiredAgo(120, theirs.privateKey)]) {
      expect((await refusalOf(createClerk({ secretKey: SECRET, authorizedParties: [] }).userOfToken(token, CALLER))).reason).toBe(
        TOKEN_EXPIRED_REASON,
      );
    }
  });

  it('answers true for a genuine token within the grace, false past it or with a wrong signature, once per refusal', async () => {
    const clerk = createClerk({ secretKey: SECRET, authorizedParties: [] });
    const genuine = await expiredHandle(clerk, expiredAgo(120));
    expect(await clerk.signedRecently(genuine)).toBe(true);
    expect(await clerk.signedRecently(genuine)).toBe(false); // used once
    expect(await clerk.signedRecently(await expiredHandle(clerk, expiredAgo(EXPIRED_GRACE_MS / 1000 + 120)))).toBe(false);
    expect(await clerk.signedRecently(await expiredHandle(clerk, expiredAgo(120, theirs.privateKey)))).toBe(false);
    expect(await clerk.signedRecently(Object.freeze({}) as ExpiredToken)).toBe(false); // not made by a refusal here
  });

  it('checks again with the clock-skew allowance widened to the grace', async () => {
    const seen: unknown[] = [];
    const spy: VerifyToken = (_token, options) => {
      seen.push(options);
      return seen.length === 1
        ? Promise.reject(new TokenVerificationError({ reason: TOKEN_EXPIRED_REASON, message: 'expired' }))
        : Promise.resolve({ sub: USER });
    };
    const clerk = createClerk({ secretKey: SECRET, authorizedParties: [], verifyToken: spy });
    expect(await clerk.signedRecently(await expiredHandle(clerk, expiredAgo(120)))).toBe(true);
    expect(seen[1]).toEqual({ secretKey: SECRET, clockSkewInMs: EXPIRED_GRACE_MS });
  });

  it('spends one key-id unit in all and asks Clerk nothing more for the second check', async () => {
    const fetch = clerkKeys();
    const clerk = createClerk({ secretKey: SECRET, authorizedParties: [], keyIds: keyIds({ perAddress: 1, inAll: 1 }), now: () => 0 });
    const handle = await expiredHandle(clerk, expiredAgo(120)); // the one unit
    const before = fetch.mock.calls.length;
    expect(await clerk.signedRecently(handle)).toBe(true);
    expect(fetch.mock.calls.length).toBe(before); // the key is cached: no call to Clerk
    expect(await refusalOf(clerk.userOfToken(tokenOf({ sub: USER }, theirs.privateKey, 'made_up'), CALLER))).toMatchObject({
      reason: 'key-id-limit',
    });
  });

  it('marks no key id known on an expiry: only a full verification does', async () => {
    const clerk = createClerk({ secretKey: SECRET, authorizedParties: [], keyIds: keyIds({ perAddress: 1, inAll: 1 }), now: () => 0 });
    await expiredHandle(clerk, expiredAgo(120)); // the one unit, and the key id is still unknown
    expect(await refusalOf(clerk.userOfToken(tokenOf({ sub: USER }), CALLER))).toMatchObject({ reason: 'key-id-limit' });
  });
});

describe('the pause after Clerk fails to answer', () => {
  const keysDown = () => new TokenVerificationError({ reason: 'jwk-remote-failed-to-load', message: 'down' });

  function failingClerk(failures: Error[]) {
    const clock = { now: 0 };
    const calls = { count: 0 };
    const verify: VerifyToken = () => {
      calls.count += 1;
      const failure = failures.shift();
      return failure === undefined ? Promise.resolve({ sub: USER, sid: 'sess_x' }) : Promise.reject(failure);
    };
    const clerk = createClerk({ secretKey: SECRET, authorizedParties: [], verifyToken: verify, now: () => clock.now });
    return { clerk, clock, calls };
  }

  it('answers unavailable without a call for a few seconds after the keys fail to load, then tries again', async () => {
    const { clerk, clock, calls } = failingClerk([keysDown()]);
    const token = tokenOf({ sub: USER });
    expect(await refusalOf(clerk.userOfToken(token, CALLER))).toMatchObject({ kind: 'unavailable', reason: 'jwk-remote-failed-to-load' });
    clock.now = PAUSE_AFTER_FAULT_MS - 1;
    expect(await refusalOf(clerk.userOfToken(token, CALLER))).toMatchObject({ kind: 'unavailable', reason: PAUSED_REASON });
    expect(calls.count).toBe(1);
    clock.now = PAUSE_AFTER_FAULT_MS;
    expect(await clerk.userOfToken(token, CALLER)).toBe(USER);
    expect(calls.count).toBe(2);
  });

  it('starts on a thrown error that is not a verdict, and not on a verdict or the key-id limit', async () => {
    const { clerk, calls } = failingClerk([new TypeError('fetch failed')]);
    await refusalOf(clerk.userOfToken(tokenOf({ sub: USER }), CALLER));
    expect(await refusalOf(clerk.userOfToken(tokenOf({ sub: USER }), CALLER))).toMatchObject({ reason: PAUSED_REASON });
    expect(calls.count).toBe(1);
    const verdict = failingClerk([new TokenVerificationError({ reason: 'token-invalid-signature', message: 'bad' })]);
    await refusalOf(verdict.clerk.userOfToken(tokenOf({ sub: USER }), CALLER));
    expect(await verdict.clerk.userOfToken(tokenOf({ sub: USER }), CALLER)).toBe(USER);
    const limited = createClerk({ secretKey: SECRET, authorizedParties: [], verifyToken: countingVerifier().verify, keyIds: keyIds({ perAddress: 0 }) });
    expect(await refusalOf(limited.userOfToken(tokenOf({ sub: USER }), CALLER))).toMatchObject({ reason: 'key-id-limit' });
    expect(await refusalOf(limited.userOfToken(tokenOf({ sub: USER }), CALLER))).toMatchObject({ reason: 'key-id-limit' }); // not paused
  });
});

describe('calls at once with the same unknown key id', () => {
  function heldClerk() {
    const held: { settle: Array<(ok: boolean) => void>; count: number } = { settle: [], count: 0 };
    const verify: VerifyToken = () => {
      held.count += 1;
      return new Promise((resolve, reject) => {
        held.settle.push((ok) => (ok ? resolve({ sub: USER, sid: 'sess_x' }) : reject(new TokenVerificationError({ reason: 'token-invalid-signature', message: 'bad' }))));
      });
    };
    const clerk = createClerk({ secretKey: SECRET, authorizedParties: [], verifyToken: verify, keyIds: keyIds({ perAddress: 1, inAll: 1 }) });
    return { clerk, held };
  }
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

  it('wait for the first check and spend one unit between them when it verifies', async () => {
    const { clerk, held } = heldClerk();
    const token = tokenOf({ sub: USER });
    const answers = Promise.all([1, 2, 3, 4].map(() => clerk.userOfToken(token, CALLER)));
    await flush();
    expect(held.count).toBe(1); // the others wait, spending nothing
    held.settle[0]?.(true);
    await flush();
    expect(held.count).toBe(4); // the key id is known: the rest are free
    held.settle.slice(1).forEach((settle) => settle(true));
    expect(await answers).toEqual([USER, USER, USER, USER]);
  });

  it('each spend a unit of their own when the first check does not verify', async () => {
    const { clerk, held } = heldClerk();
    const token = tokenOf({ sub: USER });
    const first = refusalOf(clerk.userOfToken(token, CALLER));
    const second = refusalOf(clerk.userOfToken(token, CALLER));
    await flush();
    held.settle[0]?.(false);
    expect(await first).toMatchObject({ kind: 'invalid_token', reason: 'token-invalid-signature' });
    expect(await second).toMatchObject({ kind: 'unavailable', reason: KEY_ID_LIMIT_REASON }); // its own unit: none left
    expect(held.count).toBe(1);
  });
});
