// The leaving (leave.ts) wired to the app: its one query cache and persister, the session's provider
// (Clerk, src/auth/AuthRoot.tsx), the keychain's key registry, the encrypted store, the
// reminders the phone has scheduled (src/reminders/native.ts), the phone's push token
// (src/push/native.ts), a photo's preview files left in the cache (src/photos/files.ts) and the
// home-screen widgets' note (src/widgets/shelf.ts). Settings'
// Sign out calls signOut(); the gate calls endSession() when the session is no longer accepted.
// Every caller of one provider shares one Leave, so its single-flight (a second endSession joins the
// one running) holds across the screens that ask for it.

import { appPersister, appQueryClient } from '../app-state/query-root';
import { useAuthSession } from '../auth/AuthRoot';
import type { AuthProvider } from '../auth/providers/types';
import { secureKeys } from '../lib/secure-store';
import { dropAllPreviews } from '../photos/files';
import { appPushRegistration } from '../push/native';
import { cancelAllReminders } from '../reminders/native';
import { appStorage, isStoragePersistent } from '../storage/mmkv';
import { appWidgets } from '../widgets/shelf';
import { createLeave, type Leave } from './leave';

const LEAVES = new WeakMap<AuthProvider, Leave>();

/** The one Leave of a provider, made on first use. */
export function leaveFor(provider: AuthProvider): Leave {
  const known = LEAVES.get(provider);
  if (known) return known;
  const made = createLeave({
    queryClient: appQueryClient,
    persister: appPersister(),
    provider,
    keys: secureKeys,
    storage: appStorage,
    storagePersistent: isStoragePersistent,
    cancelScheduled: cancelAllReminders,
    unregisterPush: appPushRegistration.unregister,
    pushStays: appPushRegistration.stayed,
    deleteFiles: dropAllPreviews,
    clearWidgets: appWidgets.clear,
  });
  LEAVES.set(provider, made);
  return made;
}

export function useLeave(): Leave {
  return leaveFor(useAuthSession().provider);
}
