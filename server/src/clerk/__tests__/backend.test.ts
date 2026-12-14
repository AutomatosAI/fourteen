// The real Clerk adapter (backend.ts) with @clerk/backend's own verifyToken, on tokens signed in
// the test (support/signed-tokens.ts). This pins what the installed verifyToken does: the azp
// rule, an unknown key id, the key-id limit per address and in all, and that only a session token
// signs in.

import { verifyToken } from '@clerk/backend';
import { TokenVerificationError } from '@clerk/backend/errors';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createClerk, verifyFailureOf, type VerifyToken } from '../backend.js';
import { keyIds } from '../key-ids.js';
import { readableToken, TOKEN_LIFETIME_MAX_S } from '../token-shape.js';
import { clerkUserIdOf } from '../types.js';
import { APP, CALLER, clerkKeys, part, refusalOf, SECRET, theirs, tokenOf, USER } from './support/signed-tokens.js';

afterEach(() => {
  vi.restoreAllMocks();
});

const clerkWith = (authorizedParties: readonly string[] = []) => createClerk({ secretKey: SECRET, authorizedParties });

describe('verifying a session token with @clerk/backend', () => {
  beforeEach(() => {
    clerkKeys();
  });

  it("answers the token's sub", async () => {
    expect(await clerkWith().userOfToken(tokenOf({ sub: USER }), CALLER)).toBe(USER);
  });

  it('refuses an expired token, a wrong signature and a token with no usable sub as invalid_token', async () => {
    const past = Math.floor(Date.now() / 1000) - 3600;
    const cases = [
      tokenOf({ sub: USER, iat: past, nbf: past, exp: past + 60 }),
      tokenOf({ sub: USER }, theirs.privateKey),
      tokenOf({ sub: '../organizations' }),
      tokenOf({}),
    ];
    for (const token of cases) {
      expect((await refusalOf(clerkWith().userOfToken(token, CALLER))).kind).toBe('invalid_token');
    }
  });

  it('with authorized parties: takes a listed azp, refuses another, and lets a token with NO azp through', async () => {
    const clerk = clerkWith([APP]);
    expect(await clerk.userOfToken(tokenOf({ sub: USER, azp: APP }), CALLER)).toBe(USER);
    const other = await refusalOf(clerk.userOfToken(tokenOf({ sub: USER, azp: 'https://elsewhere.test' }), CALLER));
    expect(other).toMatchObject({ kind: 'invalid_token', reason: 'token-invalid-authorized-parties' });
    expect(await clerk.userOfToken(tokenOf({ sub: USER }), CALLER)).toBe(USER);
  });

  it('without authorized parties: takes any azp', async () => {
    expect(await clerkWith().userOfToken(tokenOf({ sub: USER, azp: 'https://elsewhere.test' }), CALLER)).toBe(USER);
  });

  it('asks Clerk about a made-up key id within the limits only: past them, unavailable, never a refusal', async () => {
    const fetch = clerkKeys();
    const clerk = createClerk({ secretKey: SECRET, authorizedParties: [], keyIds: keyIds({ perAddress: 2, inAll: 2 }), now: () => 0 });
    expect(await clerk.userOfToken(tokenOf({ sub: USER }), CALLER)).toBe(USER); // the application's key id, known from now on
    const before = fetch.mock.calls.length;
    const forged = (kid: string) => tokenOf({ sub: USER }, theirs.privateKey, kid);
    expect(await refusalOf(clerk.userOfToken(forged('forged_1'), CALLER))).toMatchObject({ kind: 'invalid_token', reason: 'jwk-kid-mismatch' });
    expect(fetch.mock.calls.length).toBe(before + 1);
    expect(await refusalOf(clerk.userOfToken(forged('forged_2'), CALLER))).toMatchObject({ kind: 'unavailable', reason: 'key-id-limit' });
    expect(fetch.mock.calls.length).toBe(before + 1); // not asked
    expect(await clerk.userOfToken(tokenOf({ sub: USER }), '198.51.100.1')).toBe(USER); // a known key id is free from any address
    const [url, init] = fetch.mock.calls.at(-1) ?? [];
    expect(url).toBe('https://api.clerk.com/v1/jwks');
    expect(new Headers(init?.headers).get('authorization')).toBe(`Bearer ${SECRET}`);
  });

  it('checks with the secret key, and the parties only when there are some', async () => {
    const seen: unknown[] = [];
    const spy: VerifyToken = (_token, options) => {
      seen.push(options);
      return Promise.resolve({ sub: USER, sid: 'sess_x' });
    };
    const token = tokenOf({ sub: USER });
    await createClerk({ secretKey: SECRET, authorizedParties: [], verifyToken: spy }).userOfToken(token, CALLER);
    await createClerk({ secretKey: SECRET, authorizedParties: [APP], verifyToken: spy }).userOfToken(token, CALLER);
    expect(seen).toEqual([{ secretKey: SECRET }, { secretKey: SECRET, authorizedParties: [APP] }]);
  });
});

describe('only a session token signs in', () => {
  beforeEach(() => {
    clerkKeys();
  });

  it('refuses a token with no session id (a JWT-template token of the same application) as sid', async () => {
    for (const sid of [undefined, '', 42]) {
      expect(await refusalOf(clerkWith().userOfToken(tokenOf({ sub: USER, sid }), CALLER))).toMatchObject({
        kind: 'invalid_token',
        reason: 'sid',
      });
    }
  });

  it('refuses a token that lives longer than an hour, or expires with no issue time, as lifetime', async () => {
    const now = Math.floor(Date.now() / 1000);
    for (const claims of [{ iat: now - 10, exp: now + TOKEN_LIFETIME_MAX_S }, { iat: undefined }]) {
      expect(await refusalOf(clerkWith().userOfToken(tokenOf({ sub: USER, ...claims }), CALLER))).toMatchObject({
        kind: 'invalid_token',
        reason: 'lifetime',
      });
    }
    const longest = tokenOf({ sub: USER, iat: now - 10, exp: now - 10 + TOKEN_LIFETIME_MAX_S });
    expect(await clerkWith().userOfToken(longest, CALLER)).toBe(USER);
  });

  it('refuses a pending session as signed out, and takes an active one', async () => {
    const pending = await refusalOf(clerkWith().userOfToken(tokenOf({ sub: USER, sts: 'pending' }), CALLER));
    expect(pending).toMatchObject({ kind: 'invalid_token', reason: 'pending' });
    expect(await clerkWith().userOfToken(tokenOf({ sub: USER, sts: 'active' }), CALLER)).toBe(USER);
  });
});

describe('a token @clerk/backend cannot read', () => {
  const unreadable = [
    'not.a.token',
    `${part({ alg: 'RS256' })}.bm90LWpzb24.c2ln`, // claims that are not JSON
    `bnVsbA.${part({ sub: USER })}.c2ln`, // a header that is JSON null
    `${part({ alg: 'RS256' })}.bnVsbA.c2ln`, // claims that are JSON null
    'a.b',
  ];

  it('is invalid_token, and never reaches verifyToken (which throws plain errors for it)', async () => {
    let verified = 0;
    const spy: VerifyToken = () => {
      verified += 1;
      return Promise.resolve({ sub: USER, sid: 'sess_x' });
    };
    const clerk = createClerk({ secretKey: SECRET, authorizedParties: [], verifyToken: spy });
    for (const token of unreadable) {
      expect(readableToken(token)).toBe(false);
      expect(await refusalOf(clerk.userOfToken(token, CALLER))).toMatchObject({ kind: 'invalid_token', reason: 'token-unreadable' });
    }
    expect(verified).toBe(0);
  });

  it('would otherwise come back from verifyToken as a plain error, the class Clerk not answering throws', async () => {
    const thrown: unknown = await verifyToken('not.a.token', { secretKey: SECRET }).catch((error: unknown) => error);
    expect(thrown).toBeInstanceOf(Error);
    expect(thrown).not.toBeInstanceOf(TokenVerificationError);
  });
});

describe('what a verifyToken failure means', () => {
  it("is unavailable when Clerk's keys could not be loaded, or Clerk could not be reached", () => {
    for (const reason of ['jwk-remote-failed-to-load', 'secret-key-invalid', 'jwk-failed-to-resolve']) {
      expect(verifyFailureOf(new TokenVerificationError({ reason, message: 'MARK' }))).toMatchObject({ kind: 'unavailable', reason });
    }
    expect(verifyFailureOf(new TypeError('fetch failed'))).toMatchObject({ kind: 'unavailable', reason: 'TypeError' });
  });

  it("is invalid_token for Clerk's verdict on the token, and never carries Clerk's message", () => {
    const refused = verifyFailureOf(new TokenVerificationError({ reason: 'jwk-kid-mismatch', message: 'MARK the kid' }));
    expect(refused).toMatchObject({ kind: 'invalid_token', reason: 'jwk-kid-mismatch' });
    expect(refused.message).not.toContain('MARK');
  });
});

describe('clerkUserIdOf', () => {
  it('takes a Clerk user id and nothing that could leave a URL path', () => {
    expect(clerkUserIdOf(USER)).toBe(USER);
    for (const value of ['', 'user/../x', 'a'.repeat(129), 42, null]) expect(clerkUserIdOf(value)).toBeNull();
  });
});
