// Leaving the session (release KR9, app standard 8.4): nothing of one person ever reaches the next.
// Sign out (signOut) and a session the server ended (endSession: a 401, or Clerk refusing the
// session) run the same steps, in this order: the phone's push token taken back on the server
// (unregisterPush: DELETE /v1/me/push-token, best effort, bounded in time, a failure logged by its
// class and never a reason to stop; src/push/registration.ts), the query cache and its persisted copy
// (clearQueryCache), the provider (Clerk's sign-out on Fourteen's own Clerk application, then the
// person's keychain items), every entry of the encrypted store but the phone's own choices
// (PHONE_CHOICES: Light / Dark / System, and the look), then every keychain item that is the person's again
// (src/storage/secure-registry.ts clearUserKeys: whatever Clerk's sign-out wrote back). The
// home-screen widgets' note goes with the person's data (clearWidgets, src/widgets). The
// encrypted store's key and the install marker's file stay; the store's key goes too when the store
// was not emptied (an entry that would not delete, which still fails the leaving, or a launch whose
// store fell back to memory and never opened the file): without it the next launch cannot read what
// is left and starts a new file.
//
// Kept from Automatos Go's server switch (its clearUserData), without what Fourteen does not have:
// the workspace id, pairing, the consent step's memory and the person's files. The provider is
// signed out before anything of the person's is deleted: Clerk still needs its client item.
//
// The two ways out differ only when the provider cannot sign out (Clerk offline, or a session
// already revoked elsewhere):
// - Sign out, the person's own choice (clearUserData), stops there: the person stays signed in with
//   nothing of theirs gone but the cache, the call rejects and they are told; they may try again.
// - An ended session (endUserSession) clears the whole phone whatever the provider answers: the
//   provider's failure is logged by its class only and the store and keychain are cleared anyway,
//   because the server no longer accepts the session and the person must not stay in a shell where
//   every call is refused. Its caller then shows sign-in (src/app-state/use-sign-out.ts).
// A store entry or keychain item that could not be deleted rejects either way, after every other
// step (a keychain item stays in the registry's index for the next try). Ending a session is
// single-flight: a second request while one runs joins it, and one that comes while Sign out runs
// waits for it, so two clearings never overlap. Pure over its ports; use-leave.ts wires the app's.

import type { QueryClient } from '@tanstack/react-query';
import type { Persister } from '@tanstack/react-query-persist-client';

import { clearQueryCache } from '../api/query-client';
import type { AuthProvider } from '../auth/providers/types';
import type { SecureKeyRegistry } from '../lib/secure-keys';
import type { ListableStorage } from '../storage/encrypted-storage';
import { clearUserKeys, STORAGE_KEY_ITEM } from '../storage/secure-registry';
import { LOOK_STORAGE_KEY } from '../styles/look-choice';
import { THEME_CHOICE_STORAGE_KEY } from '../styles/theme-choice';
import { logger } from '../lib/logger';
import { takeInvite } from '../navigation/pending-invite';
import { forgetDrafts } from '../chat/drafts';
import { leaveWatch } from '../watch/on-leave';
import { advanceGeneration } from './generation';

/**
 * The encrypted store's entries leaving keeps: how the phone looks, not whose it was. Everything
 * else in the store is the person's (the cache) and goes.
 */
export const PHONE_CHOICES: readonly string[] = Object.freeze([
  THEME_CHOICE_STORAGE_KEY,
  LOOK_STORAGE_KEY,
]);

/** What clearUserData clears. */
export type ClearUserDataDeps = {
  readonly queryClient: QueryClient;
  readonly persister: Persister;
  /** The provider of the session being left (Clerk): its sign-out, then the person's items. */
  readonly provider: Pick<AuthProvider, 'signOut'>;
  /** The app's key registry (src/lib/secure-store.ts secureKeys). */
  readonly keys: Pick<SecureKeyRegistry, 'keys' | 'remove'>;
  /** The app's encrypted store, opened on first use (src/storage/mmkv.ts appStorage). */
  readonly storage: () => Pick<ListableStorage, 'keys' | 'removeItem'>;
  /** false when this launch's store fell back to memory: the file was never opened or cleared. */
  readonly storagePersistent: () => boolean;
  /** What the phone schedules for the person (the daily dry question, src/reminders): removed. */
  readonly cancelScheduled?: () => Promise<void>;
  /**
   * The phone's push token taken back on the server (src/push/registration.ts), before anything is
   * cleared: best effort, it settles on its own within a few seconds and never throws.
   */
  readonly unregisterPush?: () => Promise<void>;
  /** Sign out stopped and the person is still signed in: the phone may register for pushes again. */
  readonly pushStays?: () => void;
  /** Files the person's work left in the phone's cache (a photo's preview): deleted; never throws. */
  readonly deleteFiles?: () => void;
  /**
   * The home-screen widgets' note (src/widgets/store.ts) taken away and the widgets drawn again, so
   * they say "Open Fourteen"; never throws. On iPhone it sits outside the encrypted store.
   */
  readonly clearWidgets?: () => void;
};

export type Leave = {
  /** Sign out (app standard 8.4): the person's data goes, Clerk's session ends. */
  readonly signOut: () => Promise<void>;
  /** The server or Clerk ended the session: the same clearing, whatever the provider answers. */
  readonly endSession: () => Promise<void>;
};

function removed(store: Pick<ListableStorage, 'removeItem'>, key: string): boolean {
  try {
    store.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

/**
 * Every entry but the phone's choices, each tried; the failure (counts only, never a key) is
 * answered, not thrown, so the steps after it still run.
 */
function clearStore(storage: ClearUserDataDeps['storage']): Error | null {
  try {
    const store = storage();
    const doomed = store.keys().filter((key) => !PHONE_CHOICES.includes(key));
    const failed = doomed.filter((key) => !removed(store, key));
    if (failed.length === 0) return null;
    return new Error(`could not delete ${failed.length} encrypted store entries`);
  } catch (error) {
    return new Error('could not clear the encrypted store', { cause: error });
  }
}

/**
 * A store not emptied loses its key (crypto-shred), so no later launch can read what is left. An
 * entry that would not delete is still readable by this launch's open store, so its failure is
 * answered anyway; a store kept in memory was emptied, and fails only if the key stays.
 */
async function shredUnlessEmptied(
  deps: ClearUserDataDeps,
  left: Error | null,
): Promise<Error | null> {
  if (left === null && deps.storagePersistent()) return null;
  try {
    await deps.keys.remove(STORAGE_KEY_ITEM);
  } catch (error) {
    return left ?? new Error('could not delete the encrypted store key', { cause: error });
  }
  return left;
}

/** The person's store entries and keychain items; a store left readable rejects at the end. */
async function clearPersonData(deps: ClearUserDataDeps, how: 'left' | 'ended'): Promise<void> {
  advanceGeneration(); // work started before this point writes, sends and schedules nothing more
  takeInvite(); // an invite kept from a link is offered to the person who opened it, no one else
  deps.deleteFiles?.();
  deps.clearWidgets?.(); // a home screen shows nothing of the person once they have left
  forgetDrafts(); // words typed and not sent are the person's: the next person never sees them
  await cancelScheduled(deps);
  const storeLeft = await shredUnlessEmptied(deps, clearStore(deps.storage));
  leaveWatch(how); // the Apple Watch shows nothing of them either (src/watch/on-leave.ts)
  await clearUserKeys(deps.keys);
  if (storeLeft) throw storeLeft;
}

/** A notification left scheduled is logged by its class and never stops the clearing. */
async function cancelScheduled(deps: ClearUserDataDeps): Promise<void> {
  if (deps.cancelScheduled === undefined) return;
  try {
    await deps.cancelScheduled();
  } catch (error) {
    logger.warn('[session] could not cancel a scheduled notification', classOf(error));
  }
}

/** The push token taken back first, while the session can still call; never stops the leaving. */
async function unregisterPush(deps: ClearUserDataDeps): Promise<void> {
  if (deps.unregisterPush === undefined) return;
  try {
    await deps.unregisterPush();
  } catch (error) {
    logger.warn('[session] could not take the push token back', classOf(error));
  }
}

/** An error's class, the only thing logged of a provider's failure (its message may name a person). */
function classOf(error: unknown): string {
  return error instanceof Error ? error.name : typeof error;
}

/**
 * Sign out (KR9), in the header's order: the provider's failure stops it, and a store left readable
 * or a keychain item that could not be deleted rejects at the end.
 */
export async function clearUserData(deps: ClearUserDataDeps): Promise<void> {
  await unregisterPush(deps);
  try {
    await clearQueryCache(deps.queryClient, deps.persister);
    await deps.provider.signOut();
  } catch (error) {
    deps.pushStays?.();
    throw error;
  }
  await clearPersonData(deps, 'left');
}

/**
 * An ended session: the same steps, but the provider's failure is logged and the clearing goes on,
 * so the phone holds nothing of the person whatever the provider answered.
 */
export async function endUserSession(deps: ClearUserDataDeps): Promise<void> {
  await unregisterPush(deps);
  await clearQueryCache(deps.queryClient, deps.persister);
  try {
    await deps.provider.signOut();
  } catch (error) {
    logger.warn(
      '[session] the provider could not sign out an ended session; the phone is cleared anyway',
      classOf(error),
    );
  }
  await clearPersonData(deps, 'ended');
}

/** A call that, while a run of it is going, hands that run to every caller. */
function singleFlight(run: () => Promise<void>): {
  readonly start: () => Promise<void>;
  readonly running: () => Promise<void> | null;
} {
  let current: Promise<void> | null = null;
  const start = () => {
    if (current) return current;
    const started = run().finally(() => {
      if (current === started) current = null;
    });
    current = started;
    return started;
  };
  return { start, running: () => current };
}

export function createLeave(deps: ClearUserDataDeps): Leave {
  const signingOut = singleFlight(() => clearUserData(deps));
  const ending = singleFlight(async () => {
    // a Sign out already running finishes first, whatever it answers; the ending then runs whole
    await signingOut.running()?.catch(() => undefined);
    await endUserSession(deps);
  });
  return Object.freeze({ signOut: signingOut.start, endSession: ending.start });
}
