// What leaving a group does on the phone (US-119), once the server has answered 204: everything of
// the group goes, and what is the person's own stays. Gone: the group's answers the cache holds
// (the group, Today, the boards, the person's days, the person's switches and blocks, the group's
// part of the book: group-data.ts; and the person, read again so the gate moves to start or join), the dry answers still waiting to be sent
// for it (src/today/outbox.ts), the home-screen widgets' note (src/widgets) when it is that
// group's, and the daily dry question, cancelled until the next group (Today schedules it again
// once there is one, src/reminders). Kept: the weights (src/weight) and the private coach threads,
// both the person's; the group's share of the percent goes (forgetShare), and so do the big nights
// told to it (forgetNights), with the ones kept to themselves when it was their last group. A store another feature owns (the group chat, say)
// is cleared through a "clear this" step the caller passes. Every step is tried, each failure
// logged by its class only, and none stops the others: the person has left on the server whatever
// the phone manages. With several groups (PRD-003 US-301) the group is named: only its answers, its
// kept mark and its chat go, and the dry answers waiting and the daily question stay while the
// person is still in another group (they are the person's, for every group). Pure over its ports;
// use-leaving.ts wires the app's.

import { queryKeys } from '../api/query-keys';
import { BIG_NIGHTS_STORAGE_KEY } from '../big-nights/nights';
import { dropGroupData, REMOVED_ON_LEAVE, type GroupCache } from './group-data';
import { logger } from '../lib/logger';
import type { KeyValueStorage } from '../storage/encrypted-storage';
import { OUTBOX_STORAGE_KEY } from '../today/outbox';

/** One thing to clear; it may be async, and may throw (logged, never stopping the rest). */
export type ClearStep = () => void | Promise<void>;

export type GroupClearDeps = Readonly<{
  queryClient: GroupCache;
  storage: () => Pick<KeyValueStorage, 'removeItem'>;
  /** Every reminder the phone holds: the daily question, and the training days' (PRD-004). */
  cancelReminder: () => Promise<void>;
  /** The other features' stores of the group (the chat): each cleared in turn. */
  alsoClear?: readonly ClearStep[];
  /** The group the person is no longer in; every group's data when left out. */
  groupId?: string;
  /** Still in another group: what is the person's for every group stays (default false). */
  othersLeft?: boolean;
  /** Forgets what the weight store keeps for the group: its share (src/weight). */
  forgetShare?: (groupId: string) => void;
  /** Forgets the big nights told to the group (src/big-nights); the last group's leaving drops all. */
  forgetNights?: (groupId: string) => void;
  /** The home-screen widgets' note (src/widgets): the group's week, taken off the home screen. */
  clearWidget?: ClearStep;
}>;

/**
 * The cached answers that belong to the group, removed outright (never shown again): every family
 * group-data.ts marks so. The book keeps the person's own and drops the group's part.
 */
export const GROUP_QUERIES = REMOVED_ON_LEAVE;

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
  const lastGroup: readonly (readonly [string, ClearStep])[] = deps.othersLeft
    ? []
    : [
        ['the waiting dry answers', () => deps.storage().removeItem(OUTBOX_STORAGE_KEY)],
        ['the big nights', () => deps.storage().removeItem(BIG_NIGHTS_STORAGE_KEY)],
        ['the reminders', deps.cancelReminder],
      ];
  const { forgetShare, forgetNights, groupId } = deps;
  const nights: readonly (readonly [string, ClearStep])[] =
    forgetNights === undefined || groupId === undefined
      ? []
      : [['the big nights told to it', () => forgetNights(groupId)]];
  const share: readonly (readonly [string, ClearStep])[] =
    forgetShare === undefined || groupId === undefined
      ? []
      : [['the weight share', () => forgetShare(groupId)]];
  const steps: readonly (readonly [string, ClearStep])[] = [
    ['the cached answers', () => dropGroupData(deps.queryClient, deps.groupId)],
    ...share,
    ...nights,
    ...lastGroup,
    ...(deps.clearWidget ? [['the home-screen widgets', deps.clearWidget] as const] : []),
    ...(deps.alsoClear ?? []).map((step) => ['a feature’s store', step] as const),
    ['the person', () => deps.queryClient.invalidateQueries({ queryKey: queryKeys.me() })],
  ];
  const results: boolean[] = [];
  for (const [what, step] of steps) results.push(await tried(what, step));
  return results.filter((ok) => !ok).length;
}
