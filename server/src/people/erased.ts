// What delete all keeps of a Clerk account once its data is gone: a SHA-256 of its Clerk user id
// (never the id), for ERASED_KEPT_MS, the longest a session token made before the delete can still
// be accepted (clerk/token-shape.ts bounds a token's life). While it is kept, a call with such a
// token is answered 401 (http/erase-guard.ts) and makes no new person (people/store.ts); then the
// jobs delete it (jobs.ts).

import { createHash } from 'node:crypto';

import { TOKEN_LIFETIME_MAX_S, type ClerkUserId } from '../clerk/index.js';

const MS_PER_SECOND = 1000;
/** Room for Clerk's clock against the server's, and the library's clock-skew allowance. */
const CLOCK_ALLOWANCE_MS = 2 * 60_000;

/** How long the hash is kept after the delete. */
export const ERASED_KEPT_MS = TOKEN_LIFETIME_MAX_S * MS_PER_SECOND + CLOCK_ALLOWANCE_MS;

/** The one-way form of a Clerk user id that is kept. */
export function clerkHashOf(clerkUserId: ClerkUserId): string {
  return createHash('sha256').update(clerkUserId, 'utf8').digest('hex');
}

/** Thrown when a person would be made for a Clerk account whose data was deleted. */
export class AccountErased extends Error {
  constructor() {
    super('This account deleted its data.');
    this.name = 'AccountErased';
  }
}
