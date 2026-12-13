// Tokens signed in the test with a key made for it, and Clerk's API answering that key's JWKS as
// a stubbed fetch, so @clerk/backend's own verifyToken runs with no call leaving the process.

import { generateKeyPairSync, sign, type KeyObject } from 'node:crypto';

import { vi } from 'vitest';

import { ClerkError, type ClerkUserId } from '../../types.js';

export const SECRET = ['sk', 'test', 'k'.repeat(40)].join('_');
export const USER = 'user_fourteenTestUser0001' as ClerkUserId;
export const SESSION = 'sess_fourteenTestSession01';
export const APP = 'https://app.fourteen.test';
export const CALLER = '203.0.113.7';
export const KID = 'ins_test';
export const JWKS_URL = 'https://api.clerk.com/v1/jwks';

const keyPair = () => generateKeyPairSync('rsa', { modulusLength: 2048 });
export const ours = keyPair();
export const theirs = keyPair();
const JWK = { ...ours.publicKey.export({ format: 'jwk' }), kid: KID, alg: 'RS256', use: 'sig' };

/** Clerk's API as these tests have it: its JWKS, and nothing else. */
export const clerkKeys = () =>
  vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url !== JWKS_URL) return Promise.reject(new Error('not in this test'));
    return Promise.resolve(Response.json({ keys: [JWK] }));
  });

export const part = (value: object): string => Buffer.from(JSON.stringify(value)).toString('base64url');

/** A token with a session id by default; pass `sid: undefined` for none. */
export function tokenOf(claims: Record<string, unknown>, key: KeyObject = ours.privateKey, kid: unknown = KID): string {
  const now = Math.floor(Date.now() / 1000);
  const body = `${part({ alg: 'RS256', typ: 'JWT', kid })}.${part({ iat: now, nbf: now, exp: now + 60, sid: SESSION, ...claims })}`;
  return `${body}.${sign('RSA-SHA256', Buffer.from(body), key).toString('base64url')}`;
}

/** A token that expired `seconds` ago. */
export function expiredAgo(seconds: number, key: KeyObject = ours.privateKey, kid: unknown = KID): string {
  const exp = Math.floor(Date.now() / 1000) - seconds;
  return tokenOf({ sub: USER, iat: exp - 60, nbf: exp - 60, exp }, key, kid);
}

export async function refusalOf(work: Promise<unknown>): Promise<ClerkError> {
  const error: unknown = await work.then(
    () => null,
    (thrown: unknown) => thrown,
  );
  if (!(error instanceof ClerkError)) throw new Error('expected a ClerkError');
  return error;
}
