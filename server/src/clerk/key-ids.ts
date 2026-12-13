// The signing-key ids the library is known to hold, and a limit on asking Clerk about any other.
// @clerk/backend fetches the application's keys from Clerk whenever a token names a key id it has
// not cached, so a forged token with a made-up id would make the server call Clerk on every
// request. A known key id is asked about freely (the library has it cached). Any other spends a
// unit, and may go to Clerk only while its caller's address bucket has spent fewer than
// `perAddress` units this minute AND all callers together fewer than `inAll`: one caller cannot
// spend everyone's. Past either, the check is unavailable (a server error, never 401), so a key
// Clerk rotates during a flood is never taken as a bad token that signs everyone out.
//
// A key id becomes known only when a token with it verifies, signature included (backend.ts), so
// only this application's real keys ever get in: one, two while Clerk rotates. The table keeps at
// most MAX_KNOWN; when full, the oldest goes (first in, first out), so a rotation's old id leaves
// and the current one stays. Kept in memory, one table per replica; the per-address table is
// bounded like the refusal limit's (windows.ts).

import { windowsOf } from '../windows.js';

export const UNKNOWN_KEY_IDS_PER_ADDRESS = 3;
export const UNKNOWN_KEY_IDS_IN_ALL = 30;
const WINDOW_MS = 60_000;
const MAX_KNOWN = 8;
const MAX_TRACKED_ADDRESSES = 10_000;
const ALL = 'all';

export type KeyIdLimits = Readonly<{ perAddress?: number; inAll?: number }>;

export type KeyIds = Readonly<{
  /** True when a token with this key id has verified: it is asked about freely. Spends nothing. */
  known: (keyId: string) => boolean;
  /** True when a token with this key id, from this address bucket, may go to Clerk's check now; counts it when unknown. */
  mayAsk: (keyId: string, caller: string, nowMs: number) => boolean;
  /** A token with this key id verified: from now on it is asked about freely. */
  verified: (keyId: string) => void;
}>;

export function keyIds(limits: KeyIdLimits = {}): KeyIds {
  const perAddress = windowsOf({
    perWindow: limits.perAddress ?? UNKNOWN_KEY_IDS_PER_ADDRESS,
    windowMs: WINDOW_MS,
    maxTracked: MAX_TRACKED_ADDRESSES,
  });
  const inAll = windowsOf({ perWindow: limits.inAll ?? UNKNOWN_KEY_IDS_IN_ALL, windowMs: WINDOW_MS, maxTracked: 1 });
  // The known ids, oldest first, replaced whole on each change.
  let known: readonly string[] = [];
  const isKnown = (keyId: string): boolean => known.includes(keyId);
  const mayAsk = (keyId: string, caller: string, nowMs: number): boolean => {
    if (isKnown(keyId)) return true;
    if (perAddress.full(caller, nowMs) || inAll.full(ALL, nowMs)) return false;
    perAddress.record(caller, nowMs);
    inAll.record(ALL, nowMs);
    return true;
  };
  const verified = (keyId: string): void => {
    if (isKnown(keyId)) return;
    known = [...known, keyId].slice(-MAX_KNOWN);
  };
  return Object.freeze({ known: isKnown, mayAsk, verified });
}
