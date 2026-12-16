// The one thing the phone keeps of the store's age signal (US-309): "under 18", or nothing. It is
// kept in the encrypted store under its own key, never sent and never logged, and read again at the
// next open (check.ts), in case the store was wrong. Pure over the KeyValueStorage port. A store
// that cannot be read answers "not marked": not knowing is never held against anyone.

import type { KeyValueStorage } from '../storage/encrypted-storage';

/** The MMKV key, beside the theme choice's and the look's (the template's automatos.* names). */
export const UNDER_18_STORAGE_KEY = 'automatos.under-18';
const MARKED = 'yes';

export function readUnder18(storage: KeyValueStorage): boolean {
  try {
    return storage.getItem(UNDER_18_STORAGE_KEY) === MARKED;
  } catch {
    // an unreadable store is no answer, and no answer carries on (signal.ts)
    return false;
  }
}

/** Keeps the mark, or takes it away; false when the store refused (the screen still follows). */
export function keepUnder18(storage: KeyValueStorage, under18: boolean): boolean {
  try {
    if (under18) storage.setItem(UNDER_18_STORAGE_KEY, MARKED);
    else storage.removeItem(UNDER_18_STORAGE_KEY);
    return true;
  } catch {
    // nothing is logged about this mark; the decision still holds for this launch
    return false;
  }
}
