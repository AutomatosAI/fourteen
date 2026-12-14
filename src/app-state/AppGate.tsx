// The signed-in gate (PRD-001 §4.4, §4.5): app/(app)/_layout.tsx renders its screens through it.
// Thin wiring over gate.ts (the decision, tested): the Clerk session (accessView: loading, the
// sign-in screen, or signed in on Fourteen's own Clerk application), then, under the persisted cache
// bound to the person (Clerk's user id), the screens with the session (session.tsx): the server and
// the one client over Clerk's session token, mounted afresh for each Clerk session. A 401 that a
// fresh token does not cure, or Clerk refusing the session, ends it through the one clearing
// (use-sign-out.ts, src/session/leave.ts); a call from an earlier session ends nothing
// (src/api/reauth.ts). A 403 consent_required from any call reads the person again, so the
// onboarding gate shows the consent step.
// Signed out, the phone forgets the session's cached data (session-cache.ts). The template went on
// to discovery, the workspace bootstrap, the live events and the consent step here (TEMPLATE.md).

import { Redirect } from 'expo-router';
import { useEffect, useMemo, type ReactNode } from 'react';

import { builtInServer, type Server } from '../api/server';
import { expoTransport } from '../api/transport';
import { createApiClient } from '../api/client';
import { queryKeys } from '../api/query-keys';
import { useAuthSession } from '../auth/AuthRoot';
import { logger } from '../lib/logger';
import { routes } from '../navigation/routes';
import { accessView } from './gate';
import { GateLoading } from './GateStates';
import { appPersister, appQueryClient, PersistedCache } from './query-root';
import { AppSessionProvider } from './session';
import { forgetSession } from './session-cache';
import { useSignOutOnExpiry } from './use-sign-out';

/** The build's one server, read once: build-time values, and one object for the memos. */
const HOSTED: Server | null = builtInServer();

type SignedInProps = {
  readonly server: Server;
  /** The Clerk session this shell (and its client) was mounted for. */
  readonly sessionId: string;
  readonly children: ReactNode;
};

function SignedIn({ server, sessionId, children }: SignedInProps) {
  const auth = useAuthSession();
  useSignOutOnExpiry(sessionId);
  const { getToken, getFreshToken, onAuthExpired } = auth.clientAuth;
  const { currentSession } = auth;
  const client = useMemo(
    () =>
      createApiClient({
        server,
        getToken,
        getFreshToken,
        onAuthExpired,
        onConsentRequired: rereadPerson,
        isCurrent: () => currentSession() === sessionId,
        transport: expoTransport,
      }),
    [server, getToken, getFreshToken, onAuthExpired, currentSession, sessionId],
  );
  return (
    <AppSessionProvider server={server} client={client}>
      {children}
    </AppSessionProvider>
  );
}

/**
 * A 403 consent_required from any call: the person is read again, and the onboarding gate
 * (src/onboarding/gate.ts) shows the consent step for the wording the server asks for now.
 */
function rereadPerson(): void {
  void appQueryClient.invalidateQueries({ queryKey: queryKeys.me() });
}

/** Whatever ended the session (Sign out, a 401, another device), the next person starts clean. */
function useForgetWhenSignedOut(signedOut: boolean): void {
  useEffect(() => {
    if (!signedOut) return;
    forgetSession(appQueryClient, appPersister()).catch((error: unknown) => {
      // the saved copy is still bound to its owner (cacheBuster), so no one else can restore it
      logger.warn('[session] could not clear the cache after the session ended', error);
    });
  }, [signedOut]);
}

export function AppGate({ children }: { readonly children: ReactNode }) {
  const auth = useAuthSession();
  const access = accessView({
    hosted: HOSTED,
    isLoaded: auth.isLoaded,
    isSignedIn: auth.isSignedIn,
    ownerId: auth.ownerId,
    sessionId: auth.sessionId,
  });
  useForgetWhenSignedOut(access.kind === 'signed_out');

  if (access.kind === 'loading') return <GateLoading />;
  if (access.kind === 'signed_out') return <Redirect href={routes.welcome} />;
  return (
    <PersistedCache ownerId={access.ownerId}>
      {/* keyed by the Clerk session, so a new session mounts every screen afresh */}
      <SignedIn key={access.sessionId} sessionId={access.sessionId} server={access.server}>
        {children}
      </SignedIn>
    </PersistedCache>
  );
}
