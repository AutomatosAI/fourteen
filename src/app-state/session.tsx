// The signed-in session every screen under the gate reads (K5): the server and the one API client
// bound to the Clerk session signed in. Only under AppGate, once the gate is ready, so a screen
// never sees a half-launched session. The template's session also held the discovery document and
// the workspace; Fourteen's server has neither. The sign-in provider itself is useAuthSession()'s.

import { createContext, useContext, useMemo, type ReactNode } from 'react';

import type { ApiClient } from '../api/client';
import type { Server } from '../api/server';

export type AppSession = {
  readonly server: Server;
  readonly client: ApiClient;
};

const AppSessionContext = createContext<AppSession | null>(null);

export type AppSessionProviderProps = AppSession & { readonly children: ReactNode };

export function AppSessionProvider({ server, client, children }: AppSessionProviderProps) {
  const value = useMemo<AppSession>(() => ({ server, client }), [server, client]);
  return <AppSessionContext.Provider value={value}>{children}</AppSessionContext.Provider>;
}

/** The ready session; only on screens under the (app) gate. */
export function useAppSession(): AppSession {
  const session = useContext(AppSessionContext);
  if (!session) throw new Error('useAppSession must be used under the (app) gate');
  return session;
}

/** The one API client (D-ONE-CLIENT): every screen's calls go through it. */
export function useApiClient(): ApiClient {
  return useAppSession().client;
}
