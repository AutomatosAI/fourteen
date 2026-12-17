// The `plan` push for a plan just made (docs/api.md, "What is pushed"): the day's first plan in a
// group, made for tomorrow by a person who shares check-ins there, once a day a group (push_days), so
// a change of mind or a later plan says nothing. The plans route, the week plan and the noon job all
// make plans, and each asks here.
//
// One plan is told to another person once, however many groups the two share. The groups it is made in
// at once are sent together (push/send.ts sendPushOnce); a group whose clock reaches noon later, or
// that the person planned in again after, leaves out everyone who would have been told in a group the
// plan already stood in (`told`).

import type { Member } from '../groups/store.js';
import { sharingOf } from '../groups/sharing.js';
import type { PushEvent } from '../push/rules.js';
import type { PushDeps } from '../push/send.js';
import type { PlanWritten } from './store.js';

/** A plan as it now stands in one of the person's groups. */
export type MadePlan = Readonly<{
  groupId: string;
  me: Pick<Member, 'personId' | 'switches' | 'steppedBack'>;
  date: string;
  /** The date is tomorrow on the group's clock. */
  tomorrow: boolean;
  written: PlanWritten | null;
}>;

/** What to send, and what the same plan has already been sent for. */
export type PlanPushes = Readonly<{ events: readonly PushEvent[]; told: readonly PushEvent[] }>;

export async function planPushesOf(deps: Pick<PushDeps, 'push'>, plans: readonly MadePlan[]): Promise<PlanPushes> {
  const events: PushEvent[] = [];
  const told: PushEvent[] = [];
  for (const { groupId, me, date, tomorrow, written } of plans) {
    if (written === null || !tomorrow || !sharingOf(me).checkIns) continue;
    const event = { kind: 'plan' as const, groupId, by: me.personId, itemId: written.lineId };
    if (!written.created) told.push(event);
    else if (await deps.push.store.claimDay(groupId, date, 'plan')) events.push(event);
  }
  return { events, told };
}
