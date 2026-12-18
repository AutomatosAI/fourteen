// A week plan as it is read (docs/api.md, "The week plan"): the person's own days, and the group's
// week, who is in on each day. Both hold the days from today on, on the group's clock: a day gone by
// is nobody's to change.
//
// The group's week is read by the rule Today's plans are (plans/view.ts): another member's day shows
// while they share check-ins (and have not stepped back) and neither of the two blocked the other, so
// it is the same for every member apart from their own row. The person's own days are theirs whichever
// of their groups they are kept in, as Today's are: the named group's first, then the one joined first.

import { seesTraining, type MemberRef, type Viewer } from '../challenges/view.js';
import { PlanData } from '../chat/event-data.js';
import type { AppDeps } from '../deps.js';
import type { GroupState } from '../groups/store.js';
import type { PersonId } from '../people/ids.js';
import { addDays, datesFrom, mondayOf } from '../scoring/calendar.js';
import { LAST_OF_WEEK } from './week-line.js';
import type { MemberDay, OwnDay } from './week-store.js';

type Deps = Pick<AppDeps, 'chat'>;

export type InOnDay = Readonly<{ member: MemberRef; part: PlanData['part']; type: PlanData['type'] }>;
export type GroupDay = Readonly<{ date: string; members: readonly InOnDay[] }>;

const DAYS_PER_WEEK = 7;

/** The two weeks there is a week plan for: this one and the next, by their Mondays, on a group's today. */
export function isPlanWeek(week: string, today: string): boolean {
  const monday = mondayOf(today);
  return week === monday || week === addDays(monday, DAYS_PER_WEEK);
}

/** The days of a week from today on: none when it has gone by. */
export function openSpanOf(week: string, today: string): Readonly<{ from: string; to: string }> {
  return { from: week > today ? week : today, to: addDays(week, LAST_OF_WEEK) };
}

/** The person's own days from a date to a date, in any of their groups: one a date, the named group's first. */
export async function ownWeekOf(deps: Deps, personId: PersonId, groupId: string, span: Readonly<{ from: string; to: string }>): Promise<OwnDay[]> {
  const days = await deps.chat.weekPlans.ownDays(personId, span.from, span.to);
  const named = [...days.filter((day) => day.groupId === groupId), ...days.filter((day) => day.groupId !== groupId)];
  const firsts = named.filter((day, index) => named.findIndex((one) => one.data.date === day.data.date) === index);
  return firsts.sort((a, b) => (a.data.date < b.data.date ? -1 : 1));
}

/** Every member's days in the group from a date to a date, plans and days still waiting alike. Who may
 * be shown them is the caller's to say. */
export async function daysInGroup(deps: Deps, groupId: string, span: Readonly<{ from: string; to: string }>): Promise<MemberDay[]> {
  const lines = await deps.chat.plans.plansOn(groupId, datesFrom(span.from, span.to));
  const plans = lines.flatMap((line): MemberDay[] => {
    const data = PlanData.safeParse(line.data);
    return line.memberId === null || !data.success ? [] : [{ memberId: line.memberId, data: data.data }];
  });
  return [...plans, ...(await deps.chat.weekPlans.waitingIn(groupId, span.from, span.to))];
}

/** The other members' days the viewer may see. */
export async function othersDaysOf(deps: Deps, state: GroupState, viewer: Viewer, span: Readonly<{ from: string; to: string }>): Promise<MemberDay[]> {
  const days = await daysInGroup(deps, state.id, span);
  return days.filter((day) => day.memberId !== viewer.memberId && seesTraining(viewer, day.memberId));
}

/** Who is in on each day, the members in the group's order; a day with nobody in is left out. */
export function togetherOf(state: GroupState, viewer: Viewer, own: readonly PlanData[], others: readonly MemberDay[]): GroupDay[] {
  const days = [...own.map((data) => ({ memberId: viewer.memberId, data })), ...others];
  const dates = [...new Set(days.map((day) => day.data.date))].sort();
  return dates.flatMap((date) => {
    const members = state.members.flatMap((member): InOnDay[] => {
      const day = days.find((one) => one.memberId === member.memberId && one.data.date === date);
      if (day === undefined) return [];
      const ref = { memberId: member.memberId, displayName: member.displayName, you: member.personId === viewer.personId };
      return [{ member: ref, part: day.data.part, type: day.data.type }];
    });
    return members.length === 0 ? [] : [{ date, members }];
  });
}
