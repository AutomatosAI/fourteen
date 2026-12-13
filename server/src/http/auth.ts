// Who is asking: `Authorization: Bearer <Clerk session token>`, verified with the product's own
// Clerk application (clerk/backend.ts). The Clerk user is the token's `sub`. A missing or
// malformed token, or one Clerk does not accept, is 401 unauthorized. Clerk not answering, or the
// key-id limit reached, is a server error: never a 401, because the app signs out on a 401 and an
// outage or a flood of forged tokens must not sign anyone out. The log line names the call and
// Clerk's reason code: never Clerk's message, the token or the Clerk user id.
//
// A token is checked once per request: by the refusal limit's `tokenCheck` when the address is
// full (refusal-limit.ts), else by `signedIn`, which takes what the first check found. A genuine
// token that has just expired is let through a full address by `tokenCheck` and answered 401 by
// `signedIn` without a second check, so the app asks Clerk for a fresh token.

import type { NextFunction, Request, Response } from 'express';

import { ClerkError, type ClerkUserId } from '../clerk/index.js';
import type { AppDeps } from '../deps.js';
import { bucketOf, clientAddressOf } from './addresses.js';
import { Failure, signInUnavailable, unauthorized } from './failure.js';
import { requestIdOf } from './request-id.js';

const BEARER = /^Bearer\s+(\S+)$/i;
/** A JWT's shape: three base64url parts. Anything else never reaches Clerk. */
const JWT_SHAPE = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
/** Far longer than a Clerk session token; a longer header is not one. */
export const TOKEN_MAX_CHARS = 8192;
const NO_BEARER = 'no-bearer';

/** The token the header carries, when it has a JWT's shape; null otherwise. */
export function bearerTokenOf(header: string | undefined): string | null {
  const value = header ?? '';
  if (value.length > TOKEN_MAX_CHARS) return null;
  const token = BEARER.exec(value)?.[1];
  return token !== undefined && JWT_SHAPE.test(token) ? token : null;
}

type Locals = { clerkUserId?: ClerkUserId; expiredToken?: true };

/** The signed-in Clerk user, put there by `signedIn`. A route behind it that finds none is a bug. */
export function clerkUserOf(res: Response): ClerkUserId {
  const { clerkUserId } = res.locals as Locals;
  if (clerkUserId === undefined) throw new Error('A signed-in route ran without signedIn before it.');
  return clerkUserId;
}

type Deps = Pick<AppDeps, 'clerk' | 'log' | 'trustRealIp'>;

/** The request's address bucket, for the key-id limit's count per address. */
const callerOf = (deps: Deps, req: Request): string => bucketOf(clientAddressOf(req, deps.trustRealIp));

/** The Failure for a ClerkError. A thrown value that is not a ClerkError is thrown on. */
function refusedByClerk(deps: Deps, res: Response, error: unknown): Failure {
  if (!(error instanceof ClerkError)) throw error;
  const fields = { call: 'verify', kind: error.reason, requestId: requestIdOf(res) };
  if (error.kind === 'invalid_token') {
    deps.log.info('token.refused', fields);
    return unauthorized();
  }
  deps.log.warn('clerk.refused', fields);
  return signInUnavailable();
}

/** Verifies the bearer and records its Clerk user; a refusal is thrown as its Failure. */
async function verifyBearer(deps: Deps, req: Request, res: Response): Promise<void> {
  const token = bearerTokenOf(req.headers.authorization);
  if (token === null) {
    deps.log.info('token.refused', { call: 'verify', kind: NO_BEARER, requestId: requestIdOf(res) });
    throw unauthorized();
  }
  try {
    (res.locals as Locals).clerkUserId = await deps.clerk.userOfToken(token, callerOf(deps, req));
  } catch (error) {
    throw refusedByClerk(deps, res, error);
  }
}

export function signedIn(deps: Deps) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const locals = res.locals as Locals;
    if (locals.expiredToken === true) throw unauthorized(); // tokenCheck logged the refusal
    if (locals.clerkUserId === undefined) await verifyBearer(deps, req, res);
    next();
  };
}

/**
 * For the refusal limit: true when the request may pass a full address. That is a token that
 * verifies (its Clerk user is recorded, so signedIn does not check it again), or a genuine token
 * that expired within the grace (marked, so signedIn answers its 401 at once). False for any other
 * refusal. Clerk not answering, or the key-id limit reached, is thrown as the server error signedIn
 * would answer: never a 401 or a 429.
 */
export function tokenCheck(deps: Deps) {
  return async (req: Request, res: Response): Promise<boolean> => {
    const token = bearerTokenOf(req.headers.authorization);
    if (token === null) return false;
    const locals = res.locals as Locals;
    try {
      locals.clerkUserId = await deps.clerk.userOfToken(token, callerOf(deps, req));
      return true;
    } catch (error) {
      const failure = refusedByClerk(deps, res, error);
      if (failure.status !== 401) throw failure;
      const expired = error instanceof ClerkError ? error.expired : null;
      if (expired === null || !(await deps.clerk.signedRecently(expired))) return false;
      locals.expiredToken = true;
      return true;
    }
  };
}
