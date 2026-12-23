// The signed-in gate (PRD-001 §4.4, §4.5): app/(app)/_layout.tsx renders its screens through it.
// Thin wiring over gate.ts (the decision, tested): the Clerk session (accessView: loading, the
// sign-in screen, or signed in on Fourteen's own Clerk application), then, under the persisted cache
// bound to the person (Clerk's user id), the screens with the session (session.tsx): the server and
// the one client over Clerk's session token, mounted afresh for each Clerk session. A 401 that a
// fresh token does not cure, or Clerk refusing the session, ends it through the one clearing
// (use-sign-out.ts, src/session/leave.ts); a call from an earlier session ends nothing
// (src/api/reauth.ts). A 403 consent_required from any call reads the person again, so the
// onboarding gate shows the consent step. The client is watched for a delete-all begun
// elsewhere (a 409 erase_in_progress from any route, src/erase/watch-client.ts), and while one
// is under way the session's screens give way to "Deleting your data"
// (src/erase/EraseGate.tsx). A 404 no_group from any route (the person was removed) reads the
// person again (src/leaving/watch-no-group.ts). The phone's push token is registered here, once
// per session's client, and a push that arrives while the group chat is on screen makes it read
// again (src/push/use-push.ts). Beside it the link to the person's Apple Watch, told here too when
// nobody is signed in (src/watch).
// Signed out, the phone forgets the session's cached data (session-cache.ts). The template went on
// to discovery, the workspace bootstrap, the live events and the consent step here (TEMPLATE.md).

import { Redirect } from 'expo-router';
import { useEffect, useMemo, type ReactNode } from 'react';

import { builtInServer, type Server } from '../api/server';
import { expoTransport } from '../api/transport';
import { createApiClient } from '../api/client';
import { queryKeys } from '../api/query-keys';
import { useAuthSession } from '../auth/AuthRoot';
import { appEraseStore } from '../erase/erase-store';
import { EraseGate } from '../erase/EraseGate';
import { watchErasing } from '../erase/watch-client';
import { watchNoGroup } from '../leaving/watch-no-group';
import { logger } from '../lib/logger';
import { usePushArrivals, usePushRegistration } from '../push/use-push';
import { useWatchSignedOut } from '../watch/use-watch-link';
import { WatchLink } from '../watch/WatchLink';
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
      watchNoGroup(
        watchErasing(
          createApiClient({
            server,
            getToken,
            getFreshToken,
            onAuthExpired,
            onConsentRequired: rereadPerson,
            isCurrent: () => currentSession() === sessionId,
            transport: expoTransport,
          }),
          () => appEraseStore.dispatch(sessionId, { type: 'erasingSeen' }),
        ),
        rereadPerson,
      ),
    [server, getToken, getFreshToken, onAuthExpired, currentSession, sessionId],
  );
  return (
    <AppSessionProvider server={server} client={client}>
      <PushRegistration />
      <WatchLink sessionId={sessionId} />
      <EraseGate sessionId={sessionId}>{children}</EraseGate>
    </AppSessionProvider>
  );
}

/**
 * A 403 consent_required from any call: the person is read again, and the onboarding gate
 * (src/onboarding/gate.ts) shows the consent step for the wording the server asks for now. A 404
 * no_group does the same (src/leaving/watch-no-group.ts): the gate shows start or join.
 */
function rereadPerson(): void {
  void appQueryClient.invalidateQueries({ queryKey: queryKeys.me() });
}

/**
 * The phone's push token, sent with the session's client, and a push that arrives while the group
 * chat is on screen read in at once (src/push/use-push.ts).
 */
function PushRegistration() {
  usePushRegistration();
  usePushArrivals();
  return null;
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
  useWatchSignedOut(access.kind === 'signed_out');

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
