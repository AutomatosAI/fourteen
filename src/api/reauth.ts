// One retry after a 401 (Fourteen's change to the template's client, TEMPLATE.md): a 401 is not
// the person leaving. A session token can be refused because it was minted just before it expired,
// or by a server clock a second ahead; the provider's cached token is then stale, not the session.
// So on a 401 the client asks the provider once for a fresh token (Clerk's getToken with
// skipCache) and sends the same call again, with the same body. Only a 401 on the fresh token, or no
// fresh token to be had (the provider answers null: signed out), ends the session, through the
// client's onAuthExpired (the one leave path, src/session/leave.ts), and only while the session the
// call was made in is still the current one: a call made in an earlier session never ends a newer
// one and is never re-sent with a newer session's token. Never more than one retry per call. A 429,
// a 5xx or a network failure is not a 401: it passes through untouched and ends nothing. A fresh
// token that fails to arrive (Clerk offline) passes its own error through and ends nothing; Clerk
// refusing the session there is the provider's to report (providers/clerk.ts). Concurrent 401s on
// one token share one fresh-token request while it is in flight; once it settles it is forgotten, so
// a later 401 (a minute on, when that fresh token has itself expired) asks again. A burst whose
// retries are all refused can report the session ended more than once: the leave path joins them
// (src/session/leave.ts, single-flight).

import { resolveToken, type TokenGetter } from './auth-headers';
import { isApiError, type ApiError } from './errors';

const UNAUTHORIZED = 401;

/** One fresh token for a refused one: concurrent asks for the same refused token share it. */
export type FreshToken = (refused: string | null) => Promise<string | null>;

export type Reauth = {
  /** The provider's token for the first attempt (its cache may answer). */
  readonly getToken: TokenGetter;
  /** A fresh token for the one retry; undefined: no retry, a 401 ends the session at once. */
  readonly fresh?: FreshToken;
  /** true while the session this client was made for is the current one. */
  readonly isCurrent: () => boolean;
  /** The one report of an ended session (once per token, client.ts expiryLatch). */
  readonly expired: (token: string | null, error: ApiError) => void;
};

/** One attempt of a call, signed with the token the getter gives. */
export type Attempt<T> = (getToken: TokenGetter) => Promise<T>;

function unauthorised(error: unknown): error is ApiError {
  return isApiError(error) && error.status === UNAUTHORIZED;
}

/**
 * Single-flight over the provider's fresh-token call: asks for the same refused token while one ask
 * is in flight share it; once it settles (a token, null or a failure) the next ask goes to the
 * provider again.
 */
export function freshTokenOnce(getFreshToken: TokenGetter): FreshToken {
  let inFlight: { readonly refused: string | null; readonly fresh: Promise<string | null> } | null =
    null;
  return (refused) => {
    if (inFlight && inFlight.refused === refused) return inFlight.fresh;
    const fresh = resolveToken(getFreshToken);
    const entry = { refused, fresh };
    inFlight = entry;
    const forget = () => {
      if (inFlight === entry) inFlight = null;
    };
    fresh.then(forget, forget);
    return fresh;
  };
}

/** The 401's answer: the one retry, or the session ended, or (a stale call) neither. */
async function afterRefusal<T>(
  reauth: Reauth,
  attempt: Attempt<T>,
  refused: { readonly token: string | null; readonly error: ApiError },
): Promise<T> {
  if (!reauth.isCurrent()) throw refused.error;
  if (!reauth.fresh) {
    reauth.expired(refused.token, refused.error);
    throw refused.error;
  }
  const fresh = await reauth.fresh(refused.token);
  if (!reauth.isCurrent()) throw refused.error;
  if (fresh === null) {
    reauth.expired(refused.token, refused.error);
    throw refused.error;
  }
  try {
    return await attempt(async () => fresh);
  } catch (error) {
    if (unauthorised(error) && reauth.isCurrent()) reauth.expired(fresh, error);
    throw error;
  }
}

/** Runs the call; on a 401, at most one retry with a fresh token (see the header). */
export async function withReauth<T>(reauth: Reauth, attempt: Attempt<T>): Promise<T> {
  let sentWith: string | null = null;
  const first: TokenGetter = async () => {
    sentWith = await reauth.getToken();
    return sentWith;
  };
  try {
    return await attempt(first);
  } catch (error) {
    if (!unauthorised(error)) throw error;
    return afterRefusal(reauth, attempt, { token: sentWith, error });
  }
}
