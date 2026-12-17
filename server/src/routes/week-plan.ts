// The week plan (signed in, behind the consent gate, in a group). docs/api.md, "The week plan". It needs
// no season: it works on the day a group is started, in a warm-up and between seasons.
//
// POST   /v1/week-plan/proposal      { week, avoid } → 200 { week, days }: the week's sessions as a rule
//                                    suggests them (plans/propose.ts). Keeps nothing.
// PUT    /v1/week-plan               { week, days } → 200 { week, days }: the person's week, whole from
//                                    today on. Needs the wording that names it (consent/more.ts).
// GET    /v1/week-plan?week=         → { week, days, together }: their days and the group's week.
// DELETE /v1/week-plan/days/{date}   → 204: takes a day out, a plan or not yet one.
//
// A week is the person's and goes to each of their groups that takes it, in one transaction
// (docs/api.md, "More than one group"; routes/fan-out.ts): one for which it is this week or the next on
// its own clock. Each keeps the days that are not before its own today; a day before today in every one
// of them is 409 day_closed, and nothing is kept. A day that is today or tomorrow becomes a plan at
// once, tomorrow's with the push a plan makes; a later one waits for the job (plans/week-job.ts).
// Nothing of a week is logged but the person, a group and a count of groups.

import type { Request, Response } from 'express';
import { z } from 'zod';

import { PLAN_PARTS } from '../chat/event-data.js';
import { viewFor } from '../chat/visible.js';
import { refuseWithoutMoreConsent } from '../consent/more.js';
import { dateSchema } from '../days/schemas.js';
import type { AppDeps } from '../deps.js';
import type { GroupState, Member } from '../groups/store.js';
import { bodyOf } from '../http/body.js';
import { personOf } from '../http/consent-gate.js';
import { dayClosed, invalidRequest } from '../http/failure.js';
import { requestIdOf } from '../http/request-id.js';
import type { Person } from '../people/store.js';
import { proposalOf } from '../plans/propose.js';
import { planPushesOf } from '../plans/tell.js';
import { LAST_OF_WEEK } from '../plans/week-line.js';
import { isPlanWeek, openSpanOf, othersDaysOf, ownWeekOf, togetherOf } from '../plans/week-view.js';
import { pushOnceLater } from '../push/send.js';
import { addDays, mondayOf } from '../scoring/calendar.js';
import { CHECK_IN_TYPES, localDateOf, localNowOf, targetsIn } from '../scoring/index.js';
import { dateParamOf } from './days.js';
import { fanOutOf } from './fan-out.js';
import { mineOrRefuse, type Mine } from './groups.js';
import { groupAskOf, queryWithoutGroup } from './which-group.js';

type Deps = Pick<AppDeps, 'chat' | 'consents' | 'days' | 'groups' | 'later' | 'log' | 'now' | 'push' | 'safety'>;

const DAYS_MOST = 7;
const AVOID_MOST = 14;

const weekSchema = dateSchema.refine((date) => mondayOf(date) === date);
const inWeek = (week: string, date: string): boolean => date >= week && date <= addDays(week, LAST_OF_WEEK);

const daySchema = z.strictObject({
  date: dateSchema,
  part: z.enum(PLAN_PARTS),
  type: z
    .enum(CHECK_IN_TYPES)
    .nullable()
    .optional()
    .transform((value) => value ?? null),
});

const weekBody = z
  .strictObject({ week: weekSchema, days: z.array(daySchema).max(DAYS_MOST) })
  .refine(({ week, days }) => days.every((day) => inWeek(week, day.date)))
  .refine(({ days }) => new Set(days.map((day) => day.date)).size === days.length);

/** `avoid`: nights in the week, or the evening before its Monday. */
const proposalBody = z
  .strictObject({ week: weekSchema, avoid: z.array(dateSchema).max(AVOID_MOST).default([]) })
  .refine(({ week, avoid }) => avoid.every((date) => inWeek(week, date) || date === addDays(week, -1)));

const weekQuery = z.strictObject({ week: weekSchema });

const viewerIn = async (deps: Deps, person: Person, { state, me }: Mine) => ({
  personId: person.id,
  memberId: me.memberId,
  view: await viewFor(deps, state, person.id),
});

export function postWeekProposal(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const { week, avoid } = bodyOf(proposalBody, req);
    const person = personOf(res);
    const mine = await mineOrRefuse(deps, person, groupAskOf(req));
    const { state, me } = mine;
    const local = localNowOf(deps.now(), state.timeZone);
    if (!isPlanWeek(week, local.date)) throw invalidRequest();
    const span = openSpanOf(week, local.date);
    const record = await deps.days.recordOf({ memberId: me.memberId, displayName: me.displayName, joinedAt: me.joinedAt });
    const own = await ownWeekOf(deps, person.id, state.id, span);
    const others = await othersDaysOf(deps, state, await viewerIn(deps, person, mine), span);
    const told = await deps.chat.bigNights.datesOf(person.id, addDays(week, -1), addDays(week, LAST_OF_WEEK));
    const days = proposalOf({
      week,
      local,
      sessionsAWeek: targetsIn(record.targets, week).sessionsAWeek,
      sessions: [...record.checkIns.values()].map((one) => ({ date: one.date, minutes: localNowOf(one.startedAt, state.timeZone).minutes })),
      planned: own.filter((day) => day.plan).map((day) => day.data),
      others: others.map((day) => day.data),
      nights: [...avoid, ...told],
    });
    res.status(200).json({ week, days });
  };
}

type Planner = Readonly<{ groupId: string; state: GroupState; me: Member; today: string }>;

/** Each of the person's groups as it stands, with its own today. */
async function plannersOf(deps: Deps, person: Person, at: Date): Promise<Planner[]> {
  const memberships = await deps.groups.membershipsOf(person.id);
  const states = await Promise.all(memberships.map((membership) => deps.groups.stateOf(membership.groupId, at)));
  return states.flatMap((state) => {
    const me = state.members.find((member) => member.personId === person.id);
    return me === undefined ? [] : [{ groupId: state.id, state, me, today: localDateOf(at, state.timeZone) }];
  });
}

export function putWeekPlan(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const { week, days } = bodyOf(weekBody, req);
    const person = personOf(res);
    await refuseWithoutMoreConsent(deps, person.id);
    const at = deps.now();
    const planners = await plannersOf(deps, person, at);
    const { takers, answering } = fanOutOf(planners, groupAskOf(req), (one) => (isPlanWeek(week, one.today) ? null : invalidRequest()));
    if (days.some((day) => takers.every((one) => day.date < one.today))) throw dayClosed();
    const targets = takers.map(({ groupId, me, today }) => ({ groupId, memberId: me.memberId, today, week, days: days.filter((day) => day.date >= today) }));
    const written = await deps.chat.weekPlans.keepEvery(targets, at);
    const made = takers.map(({ groupId, me, today }, index) => ({ groupId, me, date: addDays(today, 1), tomorrow: true, written: written[index] ?? null }));
    const { events, told } = await planPushesOf(deps, made);
    pushOnceLater(deps, events, told);
    deps.log.info('week_plan.set', { person: person.id, group: answering.groupId, count: takers.length, requestId: requestIdOf(res) });
    const own = await ownWeekOf(deps, person.id, answering.groupId, openSpanOf(week, answering.today));
    res.status(200).json({ week, days: own.map((day) => day.data) });
  };
}

export function getWeekPlan(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const ask = groupAskOf(req);
    const query = weekQuery.safeParse(queryWithoutGroup(req));
    if (!query.success) throw invalidRequest();
    const { week } = query.data;
    const person = personOf(res);
    const mine = await mineOrRefuse(deps, person, ask);
    const { state } = mine;
    const today = localDateOf(deps.now(), state.timeZone);
    if (!isPlanWeek(week, today)) throw invalidRequest();
    const span = openSpanOf(week, today);
    const days = (await ownWeekOf(deps, person.id, state.id, span)).map((day) => day.data);
    const viewer = await viewerIn(deps, person, mine);
    res.status(200).json({ week, days, together: togetherOf(state, viewer, days, await othersDaysOf(deps, state, viewer, span)) });
  };
}

export function deleteWeekPlanDay(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const ask = groupAskOf(req);
    const date = dateParamOf(req);
    const person = personOf(res);
    const at = deps.now();
    const { takers, answering } = fanOutOf(await plannersOf(deps, person, at), ask, (one) => (date < one.today ? dayClosed() : null));
    await deps.chat.plans.removeEvery(
      takers.map(({ groupId, me }) => ({ groupId, memberId: me.memberId })),
      date,
      at,
    );
    deps.log.info('week_plan.day_removed', { person: person.id, group: answering.groupId, count: takers.length, requestId: requestIdOf(res) });
    res.status(204).end();
  };
}
