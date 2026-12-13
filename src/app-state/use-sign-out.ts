// Leaving the session (release KR9, app standard 8.4): Settings' Sign out runs the one clearUserData
// (src/session/leave.ts: the cache, Clerk's sign-out, the person's entries of the encrypted store and
// keychain items). The gate, seeing the session end, goes to the sign-in screen. A failure keeps the
// person where they are and says so in the taxonomy's words; the cause goes to the dev log only. The
// expiry listener ends a session the server no longer accepts (the provider only reports it) with the
// same clearing, which for an ended session goes on whatever Clerk answers (src/session/leave.ts),
// and then shows sign-in for that session even if Clerk could not sign it out (AuthSession.endHere).

import { useCallback, useEffect, useState } from 'react';

import { userMessage } from '../api/errors';
import { useAuthSession } from '../auth/AuthRoot';
import { logger } from '../lib/logger';
import { useLeave } from '../session/use-leave';
import { useToast } from '../ui';
import { SHELL_COPY } from './strings';

export type SignOut = {
  readonly signOut: () => void;
  readonly busy: boolean;
  readonly label: string;
};

export function useSignOut(): SignOut {
  const { signOut: leave } = useLeave();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const signOut = useCallback(() => {
    setBusy(true);
    leave().catch((error: unknown) => {
      logger.warn('[session] signing out failed', error);
      toast.show(userMessage(error));
      setBusy(false);
    });
  }, [leave, toast]);
  return { signOut, busy, label: SHELL_COPY.signOut };
}

/**
 * A session the server no longer accepts ends here: the phone cleared, back to sign-in, whatever
 * Clerk answers. `sessionId` is the session the signed-in shell was mounted for.
 */
export function useSignOutOnExpiry(sessionId: string): void {
  const { provider, endHere } = useAuthSession();
  const { endSession } = useLeave();
  useEffect(
    () =>
      provider.onExpired(() => {
        const cleared = endSession().catch((error: unknown) => {
          logger.warn('[session] clearing the phone after an ended session failed', error);
        });
        // sign-in, once the clearing has run, whether or not every step of it succeeded
        void cleared.then(() => endHere(sessionId));
      }),
    [provider, endSession, endHere, sessionId],
  );
}
