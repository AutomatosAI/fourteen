// The real Clerk: @clerk/backend 1.x for the product's own Clerk application. Only this folder
// imports @clerk/backend (eslint holds it). Besides checking session tokens, it deletes a user for
// delete all (users.deleteUser, with CLERK_SECRET_KEY): a 404 counts as deleted.
//
// A session token is checked with verifyToken(token, { secretKey, authorizedParties }).
// @clerk/backend 1.34.0 does it in this order: it resolves the token's key id against the
// application's signing keys (fetched from Clerk's API with CLERK_SECRET_KEY, cached in a plain
// object, and fetched again for a key id it does not hold); then it checks the claims (azp when
// authorizedParties is set, then the expiry, not-before and issued-at times, each with a
// clock-skew allowance); and only then the signature. In 1.34.0 a token with no `azp` passes the
// azp check; only a token whose `azp` is not in the list is refused.
//
// In front of the library, in order (each refusal spends no key-id unit and calls nothing):
// 1. the token's shape and key id (token-shape.ts): unreadable or a bad kid is invalid_token;
// 2. a pause: for PAUSE_AFTER_FAULT_MS after Clerk failed to answer, unavailable without a call;
// 3. the key-id limit (key-ids.ts): an unknown key id spends a unit, per address and in all.
// Before 2 and 3, a token whose unknown key id is already being checked waits for that check to end,
// spending nothing (in-flight.ts).
// After it: a key id becomes known only when a token with it verifies, signature included; and
// only a session token signs in (a `sid`, and not a pending session: token-shape.ts).
//
// signedRecently, for the refusal limit only, takes the ExpiredToken a refusal as expired carries,
// and checks the token again with the clock-skew allowance widened to EXPIRED_GRACE_MS. Because
// the expiry comes before the signature, the first refusal says nothing about who signed it; the
// second check does verify the signature, so a forged token that only claims to be expired is
// still refused. The first check found the token's key (the expiry is checked only after that, and
// key-id names the plain-object cache would answer for are refused before the library), so the key
// is cached: the second check spends no unit and makes no call.
//
// What a failure becomes: the token is bad (expired, a wrong signature, another application's key,
// an azp not listed, no usable sub, not a session token): invalid_token. Clerk's keys could not be
// loaded, or verifyToken throws anything that is not its verdict on the token: unavailable, and
// the pause starts. The key-id limit's own refusal is unavailable too, and starts no pause.

import { createClerkClient, verifyToken as clerkVerifyToken } from '@clerk/backend';
import { z } from 'zod';
import { TokenVerificationError, TokenVerificationErrorReason } from '@clerk/backend/errors';

import { errorKindOf } from '../logger.js';
import { inFlightOf } from './in-flight.js';
import { keyIds as makeKeyIds, type KeyIds } from './key-ids.js';
import { pauseOf } from './pause.js';
import { keyIdOf, sessionUserOf, type SessionClaims } from './token-shape.js';
import { ClerkError, type Clerk, type ClerkUserId, type ExpiredToken } from './types.js';

type VerifyOptions = Readonly<{ secretKey: string; authorizedParties?: string[]; clockSkewInMs?: number }>;
export type VerifyToken = (token: string, options: VerifyOptions) => Promise<SessionClaims>;
/** Deletes a Clerk user by id; throws Clerk's error (with its HTTP `status`) when Clerk refuses. */
export type DeleteUser = (clerkUserId: string) => Promise<unknown>;

export type ClerkOptions = Readonly<{
  /** CLERK_SECRET_KEY: Clerk's signing keys are fetched with it, and cached. */
  secretKey: string;
  /** CLERK_AUTHORIZED_PARTIES: empty for no azp check. */
  authorizedParties: readonly string[];
  /** Leave out for @clerk/backend's own; the tests pass their own. */
  verifyToken?: VerifyToken;
  /** Leave out for the limits in key-ids.ts; the tests pass small ones. */
  keyIds?: KeyIds;
  /** Leave out for the clock; the tests pass their own. */
  now?: () => number;
  /** Leave out for Clerk's Backend API (users.deleteUser); the tests pass their own. */
  deleteUser?: DeleteUser;
}>;

/** The key-id limit's reason, for the log. */
export const KEY_ID_LIMIT_REASON = 'key-id-limit';
/** The pause's reason, for the log. */
export const PAUSED_REASON = 'clerk-paused';
/** verifyToken's reason for a token past its expiry. */
export const TOKEN_EXPIRED_REASON: string = TokenVerificationErrorReason.TokenExpired;
/** How long after its expiry a genuine token still counts as signed, for the refusal limit only. */
export const EXPIRED_GRACE_MS = 60 * 60 * 1000;

/** verifyToken's reasons for not being able to check a token at all: the keys did not load. */
const KEYS_NOT_LOADED: ReadonlySet<string> = new Set([
  'secret-key-invalid',
  'jwk-remote-failed-to-load',
  'jwk-remote-invalid',
  'jwk-remote-missing',
  'jwk-failed-to-resolve',
  'jwk-local-missing',
]);

/** What a throw from verifyToken means: Clerk's verdict on the token, or Clerk not answering. */
export function verifyFailureOf(error: unknown): ClerkError {
  if (error instanceof TokenVerificationError) {
    const reason = String(error.reason);
    return new ClerkError(KEYS_NOT_LOADED.has(reason) ? 'unavailable' : 'invalid_token', reason);
  }
  return new ClerkError('unavailable', errorKindOf(error));
}

const Refusal = z.object({ status: z.number().int() });
const HTTP_NOT_FOUND = 404;

/** Deletes the user: Clerk not having them is done; any other failure is unavailable. */
async function deleteUserWith(remove: DeleteUser, clerkUserId: ClerkUserId): Promise<void> {
  try {
    await remove(clerkUserId);
  } catch (error) {
    const refusal = Refusal.safeParse(error);
    if (refusal.success && refusal.data.status === HTTP_NOT_FOUND) return;
    throw new ClerkError('unavailable', refusal.success ? `status-${refusal.data.status}` : errorKindOf(error));
  }
}

function realDeleteUser(secretKey: string): DeleteUser {
  return (clerkUserId) => createClerkClient({ secretKey }).users.deleteUser(clerkUserId);
}

function verifyOptionsOf(options: ClerkOptions): VerifyOptions {
  const parties = [...options.authorizedParties];
  return parties.length > 0
    ? { secretKey: options.secretKey, authorizedParties: parties }
    : { secretKey: options.secretKey };
}

export function createClerk(options: ClerkOptions): Clerk {
  const verify = options.verifyToken ?? clerkVerifyToken;
  const kids = options.keyIds ?? makeKeyIds();
  const now = options.now ?? Date.now;
  const pause = pauseOf(now);
  const verifyOptions = verifyOptionsOf(options);
  const expiredTokens = new WeakMap<ExpiredToken, string>(); // the only way signedRecently finds a token
  const inFlight = inFlightOf();

  /** The refusal for a throw from verifyToken: starts the pause, or carries the expired token. */
  const refusalOf = (error: unknown, token: string): ClerkError => {
    const failure = verifyFailureOf(error);
    if (failure.kind === 'unavailable') pause.start();
    if (failure.reason !== TOKEN_EXPIRED_REASON) return failure;
    const expired = Object.freeze({}) as ExpiredToken;
    expiredTokens.set(expired, token);
    return new ClerkError('invalid_token', failure.reason, expired);
  };

  const userOfToken = async (token: string, caller: string): Promise<ClerkUserId> => {
    const keyId = keyIdOf(token);
    const earlier = kids.known(keyId) ? undefined : inFlight.of(keyId);
    if (earlier !== undefined) await earlier; // spends nothing; never rejects
    if (pause.active()) throw new ClerkError('unavailable', PAUSED_REASON);
    if (!kids.mayAsk(keyId, caller, now())) throw new ClerkError('unavailable', KEY_ID_LIMIT_REASON);
    let claims: SessionClaims;
    try {
      const check = verify(token, verifyOptions);
      claims = await (kids.known(keyId) ? check : inFlight.record(keyId, check));
    } catch (error) {
      throw refusalOf(error, token);
    }
    kids.verified(keyId); // signature verified: this is one of the application's keys
    return sessionUserOf(claims);
  };

  const signedRecently = async (expired: ExpiredToken): Promise<boolean> => {
    const token = expiredTokens.get(expired);
    if (token === undefined) return false; // not made by a refusal as expired here
    expiredTokens.delete(expired); // used once
    return verify(token, { ...verifyOptions, clockSkewInMs: EXPIRED_GRACE_MS }).then(
      () => true,
      () => false,
    );
  };

  const remove = options.deleteUser ?? realDeleteUser(options.secretKey);
  const deleteUser = (clerkUserId: ClerkUserId): Promise<void> => deleteUserWith(remove, clerkUserId);

  return Object.freeze({ userOfToken, signedRecently, deleteUser });
}
