// What the server reads from a token itself, before and after @clerk/backend's check.
//
// Before: the token must be readable (header and claims JSON objects) and name a sane key id:
// a non-empty string of at most 128 characters that is not a property name of Object.prototype.
// The library keeps its keys in a plain object and looks a key id up as `cache[kid]`, so a kid
// such as "constructor" or "__proto__" would count as a key it holds, with no fetch. Such a token
// is refused here (reason `kid`) and never reaches the library: no key-id unit, no call.
//
// After: only a session token signs in. A Clerk JWT-template token signed by the same application
// carries no `sid` by default (reason `sid`), and a pending session, one with tasks outstanding
// (`sts` "pending"), counts as signed out, as the library's own toAuth() treats it (reason
// `pending`).

import { decodeJwt } from '@clerk/backend/jwt';

import { ClerkError, clerkUserIdOf, type ClerkUserId } from './types.js';

export const MAX_KID_CHARS = 128;
const PENDING = 'pending';

/** The claims the server reads after the library has verified a token. */
export type SessionClaims = Readonly<{ sub?: unknown; sid?: unknown; sts?: unknown }>;

const isObject = (value: unknown): boolean => typeof value === 'object' && value !== null;

/** True when @clerk/backend can read the token's header and claims, each a JSON object. */
export function readableToken(token: string): boolean {
  try {
    const { header, payload } = decodeJwt(token);
    return isObject(header) && isObject(payload);
  } catch {
    return false; // decodeJwt throws on a part that is not base64url JSON: not a token
  }
}

/** True for a key id the library may be asked about. */
export function saneKid(kid: unknown): kid is string {
  return typeof kid === 'string' && kid.length > 0 && kid.length <= MAX_KID_CHARS && !(kid in Object.prototype);
}

/** The token's key id, once the token is readable and its key id sane; else invalid_token. */
export function keyIdOf(token: string): string {
  if (!readableToken(token)) throw new ClerkError('invalid_token', 'token-unreadable');
  const { kid } = decodeJwt(token).header as { kid?: unknown };
  if (!saneKid(kid)) throw new ClerkError('invalid_token', 'kid');
  return kid;
}

/** The Clerk user of a verified session token; invalid_token for any other kind of token. */
export function sessionUserOf(claims: SessionClaims): ClerkUserId {
  const userId = clerkUserIdOf(claims.sub);
  if (userId === null) throw new ClerkError('invalid_token', 'sub');
  if (typeof claims.sid !== 'string' || claims.sid === '') throw new ClerkError('invalid_token', 'sid');
  if (claims.sts === PENDING) throw new ClerkError('invalid_token', PENDING);
  return userId;
}
