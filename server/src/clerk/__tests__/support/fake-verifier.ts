// Clerk's verifyToken, faked with no network, for tests that run the real adapter (backend.ts)
// around it: the readability check and the key-id limit run as in production. Tokens are made
// here with a readable header (naming a key id) and claims; the fake answers their claims, or
// throws what @clerk/backend throws: a TokenVerificationError with its reason. It keeps
// @clerk/backend 1.34.0's order: the key id first (an unknown one is jwk-kid-mismatch), then the
// azp rule (a listed azp passes, an unlisted one is refused, none passes), then the expiry with the
// clock-skew allowance (5 s by default, as the library's), and only then the signature. So a
// forged token that claims to be expired is refused as expired until the allowance covers it.

import { randomBytes } from 'node:crypto';

import { TokenVerificationError, TokenVerificationErrorReason } from '@clerk/backend/errors';

import type { VerifyToken } from '../../backend.js';
import type { ClerkUserId } from '../../types.js';

/** The application's signing-key id, as Clerk names one. */
export const APP_KID = 'ins_fourteen_test';
/** @clerk/backend's own clock-skew allowance when none is given. */
const LIBRARY_DEFAULT_SKEW_MS = 5000;
const MS_PER_SECOND = 1000;
/** How long Clerk's session tokens live. */
const SESSION_TOKEN_S = 60;

type Claims = Readonly<{ sub?: unknown; azp?: string; exp?: number; iat?: number; sid?: string; sts?: string }>;

/** What a test may set on a genuine token: its azp, its session id (null for none) and status. */
export type TokenOptions = Readonly<{ azp?: string; sid?: string | null; sts?: string }>;

export type FakeVerifier = Readonly<{
  verify: VerifyToken;
  /** A new Clerk user and a session token for them (with a session id), signed with the application's key. */
  signUp: (options?: TokenOptions) => Readonly<{ token: string; clerkUserId: ClerkUserId }>;
  /** A genuine token for a new user that expires at `expiresAtMs`. */
  signUpExpiring: (expiresAtMs: number) => Readonly<{ token: string; clerkUserId: ClerkUserId }>;
  /** A token Clerk did not sign, naming this key id (the application's own by default). */
  forged: (kid?: string, expiresAtMs?: number) => string;
  /** The next call fails as if Clerk's keys could not be loaded. */
  failNextWithKeysDown: () => void;
  /** How many times verifyToken was called. */
  calls: () => number;
}>;

const part = (value: object): string => Buffer.from(JSON.stringify(value)).toString('base64url');
const header = (kid: string): string => part({ alg: 'RS256', typ: 'JWT', kid });

function tokenOf(kid: string, claims: Claims): string {
  const body = part({ ...claims, nonce: randomBytes(6).toString('hex') });
  return `${header(kid)}.${body}.${randomBytes(32).toString('base64url')}`;
}

function claimsIn(token: string): Claims {
  const [, body = ''] = token.split('.');
  return JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Claims;
}

function refusal(reason: string): TokenVerificationError {
  return new TokenVerificationError({ reason, message: `MARK-CLERK-MESSAGE ${reason}` });
}

function azpRefused(claims: Claims, parties: readonly string[] | undefined): boolean {
  return parties !== undefined && claims.azp !== undefined && !parties.includes(claims.azp);
}

/** An expiry, issued 60 seconds before it as Clerk's session tokens are. */
const expiresAt = (atMs: number | undefined): Pick<Claims, 'exp' | 'iat'> =>
  atMs === undefined ? {} : { exp: Math.floor(atMs / MS_PER_SECOND), iat: Math.floor(atMs / MS_PER_SECOND) - SESSION_TOKEN_S };

export function fakeVerifier(now: () => number = Date.now): FakeVerifier {
  const signed = new Set<string>();
  let count = 0;
  let keysDown = false;
  /** The reason the token is refused, in the library's order; null when it verifies. */
  const reasonFor = (token: string, parties: readonly string[] | undefined, skewMs: number): string | null => {
    if (!token.startsWith(`${header(APP_KID)}.`)) return TokenVerificationErrorReason.JWKKidMismatch;
    const claims = claimsIn(token);
    if (azpRefused(claims, parties)) return TokenVerificationErrorReason.TokenInvalidAuthorizedParties;
    if (claims.exp !== undefined && claims.exp * MS_PER_SECOND + skewMs <= now()) return TokenVerificationErrorReason.TokenExpired;
    return signed.has(token) ? null : TokenVerificationErrorReason.TokenInvalidSignature;
  };
  const verify: VerifyToken = (token, options) => {
    count += 1;
    if (keysDown) {
      keysDown = false;
      return Promise.reject(refusal(TokenVerificationErrorReason.RemoteJWKFailedToLoad));
    }
    const reason = reasonFor(token, options.authorizedParties, options.clockSkewInMs ?? LIBRARY_DEFAULT_SKEW_MS);
    return reason === null ? Promise.resolve(claimsIn(token)) : Promise.reject(refusal(reason));
  };
  const issue = (claims: Omit<Claims, 'sub' | 'sid'>, sid: string | null = `sess_${randomBytes(8).toString('hex')}`) => {
    const clerkUserId = `user_${randomBytes(14).toString('hex')}` as ClerkUserId;
    const token = tokenOf(APP_KID, { sub: clerkUserId, ...claims, ...(sid === null ? {} : { sid }) });
    signed.add(token);
    return { token, clerkUserId };
  };
  return {
    verify,
    signUp: ({ sid, ...claims } = {}) => issue(claims, sid),
    signUpExpiring: (atMs) => issue(expiresAt(atMs)),
    forged: (kid = APP_KID, atMs) => tokenOf(kid, { sub: 'user_forged', ...expiresAt(atMs) }),
    failNextWithKeysDown: () => {
      keysDown = true;
    },
    calls: () => count,
  };
}
