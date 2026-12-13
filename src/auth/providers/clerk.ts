// The hosted sign-in provider (D-AUTH-PROVIDER): Clerk's session behind the AuthProvider seam. Pure
// over a port (AuthRoot.tsx adapts @clerk/expo's useAuth to it), so its contract runs in vitest.
//
// getToken asks for Clerk's default session token, with no JWT template (src/auth/config.ts): the
// template asked for its "mobile" template, which only Automatos's server needs. getFreshToken asks
// for the same token past Clerk's cache (skipCache), for the client's one retry after a 401. Signed out,
// getToken answers null without a request. A 401 means Clerk no longer accepts the session: the
// expiry signal hears it. Every failure leaves as an ApiError of the taxonomy (src/api/errors.ts).

import { z } from 'zod';

import { ApiError, isApiError } from '../../api/errors';
import type { SecureKeyRegistry } from '../../lib/secure-keys';
import { clearUserKeys } from '../../storage/secure-registry';
import type { ExpirySignal } from './expiry';
import type { AuthProvider } from './types';

const UNAUTHORIZED = 401;

/** What the provider asks of @clerk/expo's getToken: only whether to skip its cache. */
export type ClerkTokenOptions = { readonly skipCache: true };

/** The two calls of @clerk/expo's useAuth the provider needs. */
export type ClerkSessionPort = {
  readonly getToken: (options?: ClerkTokenOptions) => Promise<string | null>;
  readonly signOut: () => Promise<void>;
};

export type ClerkProviderDeps = {
  readonly expiry: ExpirySignal;
  /**
   * Sign-out deletes every keychain item that is the person's (src/storage/secure-registry.ts
   * clearUserKeys), never the encrypted store's key or the install id.
   */
  readonly secureKeys: Pick<SecureKeyRegistry, 'keys' | 'remove'>;
};

/** A ClerkAPIResponseError carries the FAPI status; a ClerkRuntimeError (offline) has none. */
const ClerkFailureSchema = z.object({ status: z.number().int() });

function statusOf(error: unknown): number | undefined {
  const parsed = ClerkFailureSchema.safeParse(error);
  return parsed.success ? parsed.data.status : undefined;
}

/** Clerk unreachable: network; Clerk refusing the session: auth; any other refusal: server. */
function clerkFailure(error: unknown): ApiError {
  if (isApiError(error)) return error;
  const status = statusOf(error);
  if (status === undefined) return new ApiError('network', { cause: error });
  return new ApiError(status === UNAUTHORIZED ? 'auth' : 'server', { cause: error });
}

function tokenFailure(error: unknown, expiry: ExpirySignal): ApiError {
  if (statusOf(error) === UNAUTHORIZED) expiry.notify();
  return clerkFailure(error);
}

/** A token from Clerk, every failure an ApiError; Clerk refusing the session notifies expiry. */
async function tokenFrom(
  ask: () => Promise<string | null>,
  expiry: ExpirySignal,
): Promise<string | null> {
  try {
    return await ask();
  } catch (error) {
    throw tokenFailure(error, expiry);
  }
}

const SKIP_CACHE: ClerkTokenOptions = Object.freeze({ skipCache: true });

export function createClerkProvider(
  clerk: ClerkSessionPort,
  { expiry, secureKeys }: ClerkProviderDeps,
): AuthProvider {
  return Object.freeze({
    kind: 'clerk' as const,
    getToken: () => tokenFrom(() => clerk.getToken(), expiry),
    getFreshToken: () => tokenFrom(() => clerk.getToken(SKIP_CACHE), expiry),
    /** Clerk first (it still needs its client item); the person's items go only once it is done. */
    signOut: async () => {
      try {
        await clerk.signOut();
      } catch (error) {
        throw clerkFailure(error);
      }
      await clearUserKeys(secureKeys);
    },
    onExpired: expiry.subscribe,
  });
}
