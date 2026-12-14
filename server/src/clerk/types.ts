// The product's own Clerk application, as the server sees it: who a session token names. The real
// one is backend.ts, over @clerk/backend; the tests use a verifier with no network.
//
// A failure is a ClerkError of one of two kinds:
// - invalid_token: the token is not a good session token of the application (the app gets 401);
// - unavailable: Clerk could not be asked, or the server held back from asking (the app gets a
//   server error, so a Clerk outage or a flood of forged tokens never signs anyone out).
// Its `reason` is a short id for the log (Clerk's reason code, an error's class), never Clerk's
// message, which can quote the token's claims. A token refused as expired carries `expired`: the
// only thing signedRecently takes, so the second check is reachable only after the first.

export type ClerkUserId = string & { readonly __brand: 'ClerkUserId' };

/**
 * A Clerk user id as the server takes one: letters, digits, `_` and `-`, at most 128. Loose on
 * purpose (Clerk's own ids are `user_` and letters), but it keeps the id safe in a URL path.
 */
export const CLERK_USER_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

export function clerkUserIdOf(value: unknown): ClerkUserId | null {
  return typeof value === 'string' && CLERK_USER_ID_PATTERN.test(value) ? (value as ClerkUserId) : null;
}

declare const expiredBrand: unique symbol;
/** A token the first check refused as expired. Only backend.ts makes one; nothing else can. */
export type ExpiredToken = Readonly<{ [expiredBrand]: true }>;

export type ClerkFailure = 'invalid_token' | 'unavailable';

const MESSAGES: Readonly<Record<ClerkFailure, string>> = {
  invalid_token: 'Clerk did not accept the session token.',
  unavailable: 'Clerk could not be asked.',
};

export class ClerkError extends Error {
  readonly kind: ClerkFailure;
  readonly reason: string;
  readonly expired: ExpiredToken | null;

  constructor(kind: ClerkFailure, reason: string, expired: ExpiredToken | null = null) {
    super(MESSAGES[kind]);
    this.name = 'ClerkError';
    this.kind = kind;
    this.reason = reason;
    this.expired = expired;
  }
}

export interface Clerk {
  /**
   * The Clerk user a session token names (its `sub`), once the token is verified. `caller` is the
   * request's address bucket, for the key-id limit's count per address.
   */
  userOfToken(token: string, caller: string): Promise<ClerkUserId>;
  /**
   * True when a token userOfToken has just refused as expired was still signed by the application
   * and expired at most EXPIRED_GRACE_MS ago. For the refusal limit only: such a request goes on to
   * its 401, so the app asks Clerk for a fresh token. Never a sign-in.
   */
  signedRecently(expired: ExpiredToken): Promise<boolean>;
  /**
   * Deletes the Clerk user (delete all). A user Clerk no longer has counts as deleted. Any other
   * failure is a ClerkError, unavailable.
   */
  deleteUser(clerkUserId: ClerkUserId): Promise<void>;
}
