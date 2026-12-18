// The week plan's job, every minute (docs/api.md, "The week plan"): from noon on a group's clock, each
// day of a week plan that is tomorrow there becomes a plan, with its line and its push, as if the
// person had tapped it (PUT /v1/plans). Each group's clock decides for that group; where the same day
// turns in several at once it is one act, and where one group's noon comes later it is told only to
// those the earlier one would not have told (plans/tell.ts).
//
// Run late (the server was down at noon), it catches up: a day that is today already becomes a plan with
// no push, and a day gone by is deleted. Run twice, or on two servers at once, it makes one plan: the
// row deleted is the claim (plans/week-store.ts turnEvery). One person's failure never stops the others.

import type { AppDeps } from '../deps.js';
import { MembershipEnded } from '../groups/current-member.js';
import { errorKindOf } from '../logger.js';
import { sendPushOnce, type PushDeps } from '../push/send.js';
import { addDays, localNowOf, NOON_MINUTES } from '../scoring/calendar.js';
import type { PlanWritten } from './store.js';
import { planPushesOf, type MadePlan } from './tell.js';
import type { WaitingDay } from './week-store.js';

export type WeekJobDeps = PushDeps & Pick<AppDeps, 'chat'>;

const DAY_MS = 86_400_000;
const ISO_DATE = 10;
/** No clock is more than a day ahead of UTC, so no group's tomorrow is later than this many UTC days on. */
const TOMORROW_AT_MOST = 2;

type When = 'gone' | 'today' | 'tomorrow' | 'later';

/** Where a waiting day stands on its group's clock; tomorrow only from noon. */
function whenOf(day: WaitingDay, now: Date): When {
  const local = localNowOf(now, day.zone);
  if (day.date < local.date) return 'gone';
  if (day.date === local.date) return 'today';
  return day.date === addDays(local.date, 1) && local.minutes >= NOON_MINUTES ? 'tomorrow' : 'later';
}

/** A plan of the person's as planPushesOf reads it; null when they left the group in between. */
async function madeIn(deps: WeekJobDeps, day: WaitingDay, tomorrow: boolean, written: PlanWritten | null, now: Date): Promise<MadePlan[]> {
  const state = await deps.groups.stateOf(day.groupId, now);
  const me = state.members.find((member) => member.memberId === day.memberId);
  return me === undefined ? [] : [{ groupId: day.groupId, me, date: day.date, tomorrow, written }];
}

/** The same day's plans that stood before this run, in the person's other groups: who they would tell
 * has been told. */
async function stoodBefore(deps: WeekJobDeps, due: readonly WaitingDay[], first: WaitingDay, now: Date): Promise<MadePlan[]> {
  const memberships = await deps.groups.membershipsOf(first.personId);
  const others = memberships.filter((membership) => !due.some((day) => day.groupId === membership.groupId));
  const found = await Promise.all(
    others.map(async ({ groupId, memberId }) => {
      const line = (await deps.chat.plans.plansOn(groupId, [first.date])).find((one) => one.memberId === memberId);
      if (line === undefined) return [];
      return madeIn(deps, { ...first, groupId, memberId }, true, { lineId: line.id, created: false }, now);
    }),
  );
  return found.flat();
}

/** One person's one day, in the groups where it is due: how many plans it made. */
async function turnDay(deps: WeekJobDeps, due: readonly WaitingDay[], now: Date): Promise<number> {
  const [first] = due;
  if (first === undefined) return 0;
  const written = await deps.chat.weekPlans.turnEvery(due, first.date, now);
  const tomorrow = due.map((day) => whenOf(day, now) === 'tomorrow');
  if (tomorrow.includes(true)) {
    const made = await Promise.all(due.map((day, index) => madeIn(deps, day, tomorrow[index] ?? false, written[index] ?? null, now)));
    const { events, told } = await planPushesOf(deps, [...(await stoodBefore(deps, due, first, now)), ...made.flat()]);
    await sendPushOnce(deps, events, told);
  }
  return written.filter((one) => one !== null).length;
}

/** The days of one person and date together, in the order read. */
function byPersonAndDay(days: readonly WaitingDay[]): (readonly WaitingDay[])[] {
  const keys = [...new Set(days.map((day) => `${day.personId} ${day.date}`))];
  return keys.map((key) => days.filter((day) => `${day.personId} ${day.date}` === key));
}

/** One run at `now`. */
export async function turnWeekPlans(deps: WeekJobDeps, now: Date): Promise<void> {
  const upTo = new Date(now.getTime() + TOMORROW_AT_MOST * DAY_MS).toISOString().slice(0, ISO_DATE);
  let turned = 0;
  for (const days of byPersonAndDay(await deps.chat.weekPlans.waitingUpTo(upTo))) {
    const [first] = days;
    if (first === undefined) continue;
    try {
      const gone = days.filter((day) => whenOf(day, now) === 'gone');
      if (gone.length > 0) await deps.chat.weekPlans.drop(gone.map((day) => day.memberId), first.date);
      turned += await turnDay(deps, days.filter((day) => ['today', 'tomorrow'].includes(whenOf(day, now))), now);
    } catch (error) {
      if (error instanceof MembershipEnded) continue; // left while it ran: its days went with it
      deps.log.warn('job.failed', { person: first.personId, call: 'week-plans', kind: errorKindOf(error) });
    }
  }
  if (turned > 0) deps.log.info('week_plans.turned', { count: turned });
}
