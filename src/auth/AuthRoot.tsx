// The sign-in root (PRD-001 §4.5, D-AUTH-PROVIDER): ClerkProvider on Fourteen's own Clerk
// application with the build's publishable key (EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY only), the
// keychain token cache (token-cache.ts) and the native passkeys @clerk/expo-passkeys provides, with
// Clerk's SDK telemetry off (telemetry={false}: on a development key Clerk would send SDK usage
// events to clerk-telemetry.com, R11). A build that cannot sign in (no server address or no Clerk
// key) shows its honest not-configured state on the sign-in screens (KC2). The shell reads the
// session through useAuthSession(). The template also chose a paired phone's session for a
// self-hosted server here; Fourteen has one server and one sign-in. Logic lives in the .ts files
// beside it, tested.

import { ClerkProvider, useAuth } from '@clerk/expo';
import { passkeys } from '@clerk/expo-passkeys';
import { useSegments } from 'expo-router';
import KeyRound from 'lucide-react-native/icons/key-round';
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { PoweredBy } from '../brand/PoweredBy';
import { env } from '../lib/env';
import { secureKeys } from '../lib/secure-store';
import { EmptyState, Screen } from '../ui';
import { hostedSignInConfigured } from './config';
import { bindProvider, type ClientAuth } from './providers/binding';
import { createClerkProvider, type ClerkSessionPort } from './providers/clerk';
import type { AuthProvider } from './providers/types';
import { AUTH_COPY } from './strings';
import { createTokenCache } from './token-cache';

const tokenCache = createTokenCache(secureKeys);

/** The route group of the sign-in screens (app/(auth)). */
const SIGN_IN_GROUP = '(auth)';

export type AuthSession = {
  /** false until the provider has read what it holds (the shell shows loading meanwhile). */
  readonly isLoaded: boolean;
  readonly isSignedIn: boolean;
  /** Whose session it is (Clerk's user id): the persisted cache's owner. */
  readonly ownerId: string | null;
  /** Which session it is (Clerk's session id): the signed-in shell mounts afresh for each one. */
  readonly sessionId: string | null;
  /**
   * The current Clerk session's id, read at the moment of asking: a client made for an earlier
   * session sees it is no longer current (src/api/reauth.ts), however long its call took.
   */
  readonly currentSession: () => string | null;
  /**
   * Shows sign-in for this session whatever Clerk still holds: an ended session whose sign-out
   * Clerk could not complete (offline, or the session revoked elsewhere) is over on this phone all
   * the same (src/app-state/use-sign-out.ts).
   */
  readonly endHere: (sessionId: string) => void;
  readonly provider: AuthProvider;
  /** Spread into createApiClient's options: the bearer and the 401 → onExpired binding. */
  readonly clientAuth: ClientAuth;
};

const AuthSessionContext = createContext<AuthSession | null>(null);

/** The active sign-in session; only under AuthRoot. */
export function useAuthSession(): AuthSession {
  const session = useContext(AuthSessionContext);
  if (!session) throw new Error('useAuthSession must be used within AuthRoot');
  return session;
}

/**
 * useAuth hands out a new getToken every render, so the provider (and the listeners on its expiry
 * signal) is built once over refs. Both refs, Clerk's calls and the session's id, are written at the
 * same point, while rendering, not in an effect: the screens of a new session send their first
 * calls from their own effects, which run before this component's, and so already read this
 * render's session and this render's getToken. What is guaranteed: from the commit of a render on,
 * every call reads that render's values or a later one's. What is not: React may start a render it
 * then throws away (concurrent rendering), and until the next render commits the refs hold that
 * render's values, which are Clerk's newer state, never an older one.
 */
function ClerkSession({ children }: { readonly children: ReactNode }) {
  const { getToken, signOut, isLoaded, isSignedIn, userId, sessionId } = useAuth();
  const [endedId, setEndedId] = useState<string | null>(null);
  const ended = sessionId != null && sessionId === endedId;
  const latest = useRef<ClerkSessionPort>({ getToken, signOut: () => signOut() });
  latest.current = { getToken, signOut: () => signOut() };
  const currentId = useRef<string | null>(null);
  currentId.current = ended ? null : (sessionId ?? null);
  const currentSession = useCallback(() => currentId.current, []);
  const endHere = useCallback((id: string) => setEndedId(id), []);

  const binding = useMemo(
    () =>
      bindProvider((expiry) =>
        createClerkProvider(
          {
            getToken: (options) => latest.current.getToken(options),
            signOut: () => latest.current.signOut(),
          },
          { expiry, secureKeys },
        ),
      ),
    [],
  );
  const session = useMemo<AuthSession>(
    () => ({
      isLoaded,
      isSignedIn: isSignedIn === true && !ended,
      ownerId: ended ? null : (userId ?? null),
      sessionId: ended ? null : (sessionId ?? null),
      currentSession,
      endHere,
      ...binding,
    }),
    [isLoaded, isSignedIn, ended, userId, sessionId, currentSession, endHere, binding],
  );
  return <AuthSessionContext.Provider value={session}>{children}</AuthSessionContext.Provider>;
}

function HostedSession({ children }: { readonly children: ReactNode }) {
  return (
    <ClerkProvider
      publishableKey={env.clerkPublishableKey}
      tokenCache={tokenCache}
      __experimental_passkeys={passkeys}
      telemetry={false}
    >
      <ClerkSession>{children}</ClerkSession>
    </ClerkProvider>
  );
}

/** No sign-in in this build: signed out, holding nothing. */
const NO_SIGN_IN: AuthProvider = Object.freeze({
  kind: 'clerk' as const,
  getToken: async () => null,
  getFreshToken: async () => null,
  signOut: async () => undefined,
  onExpired: () => () => undefined,
});

const SIGNED_OUT: AuthSession = Object.freeze({
  isLoaded: true,
  isSignedIn: false,
  ownerId: null,
  sessionId: null,
  currentSession: () => null,
  endHere: () => undefined,
  provider: NO_SIGN_IN,
  clientAuth: Object.freeze({
    getToken: async () => null,
    getFreshToken: async () => null,
    onAuthExpired: () => undefined,
  }),
});

function SignInNotConfigured() {
  return (
    <Screen scroll>
      <EmptyState
        icon={KeyRound}
        title={AUTH_COPY.notConfiguredTitle}
        message={AUTH_COPY.notConfiguredMessage}
      />
      <PoweredBy centred />
    </Screen>
  );
}

/** The not-configured state blocks the sign-in screens only (KC2). */
function SignInOff({ children }: { readonly children: ReactNode }) {
  const onSignIn = useSegments()[0] === SIGN_IN_GROUP;
  return (
    <AuthSessionContext.Provider value={SIGNED_OUT}>
      {onSignIn ? <SignInNotConfigured /> : children}
    </AuthSessionContext.Provider>
  );
}

export function AuthRoot({ children }: { readonly children: ReactNode }) {
  if (!hostedSignInConfigured(env)) return <SignInOff>{children}</SignInOff>;
  return <HostedSession>{children}</HostedSession>;
}
