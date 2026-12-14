// What leaving a group does on the phone (US-119), once the server has answered 204: everything of
// the group goes, and what is the person's own stays. Gone: the group's answers the cache holds
// (the group, Today, the boards, the person's days, the person's switches and blocks, and the
// person, read again so the gate moves to start or join), the dry answers still waiting to be sent
// for it (src/today/outbox.ts), and the daily dry question, cancelled until the next group (Today
// schedules it again once there is one, src/reminders). Kept: the weight (src/weight) and the
// private coach threads, both the person's. A store another feature owns (the group chat, say)
// is cleared through a "clear this" step the caller passes. Every step is tried, each failure
// logged by its class only, and none stops the others: the person has left on the server whatever
// the phone manages. Pure over its ports; use-leaving.ts wires the app's.

import type { QueryClient } from '@tanstack/react-query';

import { queryKeys } from '../api/query-keys';
import { logger } from '../lib/logger';
import type { KeyValueStorage } from '../storage/encrypted-storage';
import { OUTBOX_STORAGE_KEY } from '../today/outbox';

/** One thing to clear; it may be async, and may throw (logged, never stopping the rest). */
export type ClearStep = () => void | Promise<void>;

export type GroupClearDeps = Readonly<{
  queryClient: Pick<QueryClient, 'removeQueries' | 'invalidateQueries'>;
  storage: () => Pick<KeyValueStorage, 'removeItem'>;
  cancelReminder: () => Promise<void>;
  /** The other features' stores of the group (the chat): each cleared in turn. */
  alsoClear?: readonly ClearStep[];
}>;

/** The cached answers that belong to the group, removed outright (never shown again). */
export const GROUP_QUERIES = Object.freeze([
  queryKeys.group(),
  queryKeys.today(),
  queryKeys.boards(),
  ['days'],
  queryKeys.sharing(),
  queryKeys.notifications(),
  queryKeys.blocks(),
] as const);

const classOf = (error: unknown) => (error instanceof Error ? error.name : typeof error);

async function tried(what: string, step: ClearStep): Promise<boolean> {
  try {
    await step();
    return true;
  } catch (error) {
    logger.warn(`[leaving] could not clear ${what}`, classOf(error));
    return false;
  }
}

/** Clears the group from the phone; answers how many steps failed (0 when all went). */
export async function clearGroupFromPhone(deps: GroupClearDeps): Promise<number> {
  const steps: readonly (readonly [string, ClearStep])[] = [
    [
      'the cached answers',
      () => GROUP_QUERIES.forEach((queryKey) => deps.queryClient.removeQueries({ queryKey })),
    ],
    ['the waiting dry answers', () => deps.storage().removeItem(OUTBOX_STORAGE_KEY)],
    ['the daily question', deps.cancelReminder],
    ...(deps.alsoClear ?? []).map((step) => ['a feature’s store', step] as const),
    ['the person', () => deps.queryClient.invalidateQueries({ queryKey: queryKeys.me() })],
  ];
  const results: boolean[] = [];
  for (const [what, step] of steps) results.push(await tried(what, step));
  return results.filter((ok) => !ok).length;
}
