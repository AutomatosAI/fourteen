// Who is in today and tomorrow, as Today shows it (docs/api.md, "Plans"): the person's own plan
// always, another member's while they share check-ins and neither of the two blocked the other.
// Plans need no season.

import type { MemberRef, Viewer } from '../challenges/view.js';
import { seesTraining } from '../challenges/view.js';
import { PlanData } from '../chat/event-data.js';
import type { AppDeps } from '../deps.js';
import type { GroupState } from '../groups/store.js';
import { addDays, type LocalNow } from '../scoring/calendar.js';

export type PlanView = Readonly<{ member: MemberRef; part: PlanData['part']; type: PlanData['type'] }>;

export type PlansView = Readonly<{ today: readonly PlanView[]; tomorrow: readonly PlanView[] }>;

/** Today's and tomorrow's plans on the group's clock, in the order they were made. */
export async function plansTodayOf(deps: Pick<AppDeps, 'chat'>, state: GroupState, local: LocalNow, viewer: Viewer): Promise<PlansView> {
  const tomorrow = addDays(local.date, 1);
  const lines = await deps.chat.plans.plansOn(state.id, [local.date, tomorrow]);
  const views = lines.flatMap((line) => {
    const data = PlanData.safeParse(line.data);
    const member = state.members.find((one) => one.memberId === line.memberId);
    if (!data.success || member === undefined || !seesTraining(viewer, member.memberId)) return [];
    const ref = { memberId: member.memberId, displayName: member.displayName, you: member.personId === viewer.personId };
    return [{ date: data.data.date, plan: { member: ref, part: data.data.part, type: data.data.type } }];
  });
  return {
    today: views.filter((one) => one.date === local.date).map((one) => one.plan),
    tomorrow: views.filter((one) => one.date === tomorrow).map((one) => one.plan),
  };
}
