// An invite link opened before the person can join (signed out, or before consent or the name) is
// kept here, then offered once they can: the onboarding gate sends them to Join, which takes it
// (US-104). Held in memory for this run of the app: it is a code, not the person's data, and a
// sign-out forgets it with everything else. Pure, so vitest loads it.

import { isInviteCode, normaliseCode } from '../group/invite-code';

let pending: string | null = null;

/** Keeps a code from a link; a code that is not one is never kept. */
export function keepInvite(code: string): void {
  const normal = normaliseCode(code);
  pending = isInviteCode(normal) ? normal : null;
}

/** The kept code, still kept. */
export function pendingInvite(): string | null {
  return pending;
}

/** The kept code, forgotten as it is handed over: Join offers it once. */
export function takeInvite(): string | null {
  const code = pending;
  pending = null;
  return code;
}
