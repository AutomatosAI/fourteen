// Today for a person in several groups (docs/api.md, GET /v1/today): everything is the named group's,
// with the parts that are the person's own. `dry.today`, `dry.yesterday` and `checkInDays` say what
// is open in any of their groups (a day's answer is the same in each that took it), and so do the
// caller's own `plans`. Each other group's days are worked out by the same scoring (todayOf) on that
// group's own clock and season, over the person's own record there and nobody else's: nothing of
// another group's members is read.

import type { AppDeps } from '../deps.js';
import type { DayContext } from '../days/store.js';
import { PlanData } from '../chat/event-data.js';
import type { Person } from '../people/store.js';
import type { PlansView, PlanView } from '../plans/view.js';
import { addDays } from '../scoring/calendar.js';
import { todayOf, type TodayView } from '../scoring/index.js';

type Deps = Pick<AppDeps, 'days' | 'chat'>;

/** What the person's own days are in one other group, by that group's scoring. */
type OwnDays = Pick<TodayView, 'checkInDays'> & Pick<TodayView['dry'], 'today' | 'yesterday'>;

async function ownDaysIn(deps: Deps, person: Person, context: DayContext, now: Date): Promise<OwnDays> {
  const ref = { memberId: context.memberId, displayName: person.displayName ?? '', joinedAt: context.joinedAt };
  const record = await deps.days.recordOf(ref);
  const season = { ...context.season, forfeit: null, sessionsTarget: null, dryDaysTarget: null };
  const view = todayOf({ season, previous: context.previous, zone: context.zone, now, people: [record] }, context.memberId);
  return { checkInDays: view.checkInDays, today: view.dry.today, yesterday: view.dry.yesterday };
}

/** The named group's answer with the person's own days from every group: the named group's own
 * first, then each other's in join order, for the first that has one. */
function withOwnDays(view: TodayView, others: readonly OwnDays[]): TodayView {
  const checkInDays = [...new Set([...view.checkInDays, ...others.flatMap((one) => one.checkInDays)])].sort();
  const today = view.dry.today ?? others.find((one) => one.today !== null)?.today ?? null;
  const yesterday = view.dry.yesterday ?? others.find((one) => one.yesterday !== null)?.yesterday ?? null;
  return { ...view, checkInDays, dry: { ...view.dry, today, yesterday } };
}

/** The caller's own plans in their other groups for the named group's today and tomorrow. */
async function ownPlansIn(deps: Deps, others: readonly DayContext[], days: readonly string[]): Promise<PlanData[]> {
  const lines = await Promise.all(others.map((context) => deps.chat.plans.plansOn(context.groupId, days)));
  return others.flatMap((context, index) =>
    (lines[index] ?? []).flatMap((line) => {
      const data = PlanData.safeParse(line.data);
      return line.memberId === context.memberId && data.success ? [data.data] : [];
    }),
  );
}

function withOwnPlan(plans: readonly PlanView[], own: readonly PlanData[], date: string, me: PlanView['member']): PlanView[] {
  const mine = own.find((plan) => plan.date === date);
  if (mine === undefined || plans.some((plan) => plan.member.you)) return [...plans];
  return [...plans, { member: me, part: mine.part, type: mine.type }];
}

export type Named = Readonly<{ groupId: string; memberId: string; date: string }>;

/** The named group's Today and plans, with what is the person's own from all their groups. */
export async function acrossGroups(
  deps: Deps,
  person: Person,
  named: Named,
  view: TodayView,
  plans: PlansView,
  now: Date,
): Promise<Readonly<{ view: TodayView; plans: PlansView }>> {
  const contexts = await deps.days.contextsOf(person.id, now);
  const others = contexts.filter((context) => context.groupId !== named.groupId);
  if (others.length === 0) return { view, plans };
  const ownDays = await Promise.all(others.map((context) => ownDaysIn(deps, person, context, now)));
  const tomorrow = addDays(named.date, 1);
  const own = await ownPlansIn(deps, others, [named.date, tomorrow]);
  const me = { memberId: named.memberId, displayName: person.displayName ?? '', you: true };
  return {
    view: withOwnDays(view, ownDays),
    plans: { today: withOwnPlan(plans.today, own, named.date, me), tomorrow: withOwnPlan(plans.tomorrow, own, tomorrow, me) },
  };
}
