// What the shell does to the query cache around a session (D-CACHE, D-ONE-CLIENT). Signed out
// (Sign out, an expired session, or one ended elsewhere), the phone forgets every cached query, in
// memory and on disk. The template also seeded and dropped the workspace's data here; Fourteen has
// no workspace. Pure over its ports; AppGate wires the app's QueryClient and persister.

import type { QueryClient } from '@tanstack/react-query';
import type { Persister } from '@tanstack/react-query-persist-client';

import { clearQueryCache } from '../api/query-client';

/** Signed out: the next person to sign in on this phone starts from nothing. */
export async function forgetSession(queryClient: QueryClient, persister: Persister): Promise<void> {
  await clearQueryCache(queryClient, persister);
}
