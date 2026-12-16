// Plans: who is in for a session today or tomorrow (signed in, behind the consent gate, in a group).
// docs/api.md, "Plans". They need no season: they work before and between seasons.
//
// PUT    /v1/plans/{date}   { part, type } → 204: the person's plan for the day, changed in place.
// DELETE /v1/plans/{date}   → 204: takes it back.
//
// A plan is kept in each of the person's groups for which the date is today or tomorrow on its
// clock, in one transaction (docs/api.md, "More than one group"; routes/fan-out.ts); 409 day_closed
// only when it is neither in any group. The day's first
// plan in the group, made for tomorrow by a person who shares check-ins, is pushed to the others
// ("{Name} is training tomorrow. Are you in?"): once a day a group (push_days), so a change of mind
// or a later plan says nothing. The log holds the person and the group only.

import type { Request, Response } from 'express';
import { z } from 'zod';

import { PLAN_PARTS } from '../chat/event-data.js';
import { dateSchema } from '../days/schemas.js';
import type { AppDeps } from '../deps.js';
import { sharingOf } from '../groups/sharing.js';
import { bodyOf } from '../http/body.js';
import { personOf } from '../http/consent-gate.js';
import { dayClosed, invalidRequest } from '../http/failure.js';
import { requestIdOf } from '../http/request-id.js';
import type { Person } from '../people/store.js';
import type { PlanWritten } from '../plans/store.js';
import { pushOnceLater } from '../push/send.js';
import { addDays } from '../scoring/calendar.js';
import { CHECK_IN_TYPES, localNowOf } from '../scoring/index.js';
import { fanOutOf } from './fan-out.js';
import type { Mine } from './groups.js';
import { groupAskOf } from './which-group.js';

type Deps = Pick<AppDeps, 'chat' | 'groups' | 'now' | 'push' | 'log' | 'later'>;

const planBody = z.strictObject({
  part: z.enum(PLAN_PARTS),
  type: z
    .enum(CHECK_IN_TYPES)
    .nullable()
    .optional()
    .transform((value) => value ?? null),
});

type Planning = Mine & Readonly<{ groupId: string; tomorrow: boolean }>;

/** Each of the person's groups as it stands, with whether the date is today or tomorrow on its clock. */
async function planningsOf(deps: Deps, person: Person, date: string): Promise<(Planning & { open: boolean })[]> {
  const at = deps.now();
  const memberships = await deps.groups.membershipsOf(person.id);
  const states = await Promise.all(memberships.map((membership) => deps.groups.stateOf(membership.groupId, at)));
  return states.flatMap((state) => {
    const me = state.members.find((member) => member.personId === person.id);
    if (me === undefined) return []; // left between the two reads
    const today = localNowOf(at, state.timeZone).date;
    const tomorrow = addDays(today, 1);
    return [{ state, me, groupId: state.id, tomorrow: date === tomorrow, open: date === today || date === tomorrow }];
  });
}

/** The groups that take a plan for the date (today or tomorrow on each one's clock): 409 day_closed
 * when none does, 404 no_group in none (routes/fan-out.ts). */
async function plannersOrRefuse(deps: Deps, req: Request, res: Response): Promise<Readonly<{ date: string; takers: readonly Planning[] }>> {
  const ask = groupAskOf(req);
  const date = dateSchema.safeParse(req.params.date);
  if (!date.success) throw invalidRequest();
  const plannings = await planningsOf(deps, personOf(res), date.data);
  const { takers } = fanOutOf(plannings, ask, (planning) => (planning.open ? null : dayClosed()));
  return { date: date.data, takers };
}

/** The day's first plan in a group, made for tomorrow by a person who shares check-ins there, is
 * pushed to it once a day; one person is told once however many groups they share. */
async function pushFirst(deps: Deps, date: string, takers: readonly Planning[], written: readonly (PlanWritten | null)[]): Promise<void> {
  const events = [];
  for (const [index, planning] of takers.entries()) {
    const one = written[index];
    if (one === null || one === undefined || !one.created || !planning.tomorrow || !sharingOf(planning.me).checkIns) continue;
    if (!(await deps.push.store.claimDay(planning.groupId, date, 'plan'))) continue;
    events.push({ kind: 'plan' as const, groupId: planning.groupId, by: planning.me.personId, itemId: one.lineId });
  }
  pushOnceLater(deps, events);
}

const groupsOf = (takers: readonly Planning[]) => takers.map((planning) => ({ groupId: planning.groupId, memberId: planning.me.memberId }));

export function putPlan(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const body = bodyOf(planBody, req);
    const { date, takers } = await plannersOrRefuse(deps, req, res);
    const data = { date, part: body.part, type: body.type };
    const written = await deps.chat.plans.putEvery(groupsOf(takers).map((target) => ({ ...target, data })), deps.now());
    await pushFirst(deps, date, takers, written);
    const person = personOf(res);
    deps.log.info('plan.set', { person: person.id, group: takers[0]?.groupId, count: takers.length, requestId: requestIdOf(res) });
    res.status(204).end();
  };
}

export function deletePlan(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const { date, takers } = await plannersOrRefuse(deps, req, res);
    await deps.chat.plans.removeEvery(groupsOf(takers), date, deps.now());
    const person = personOf(res);
    deps.log.info('plan.removed', { person: person.id, group: takers[0]?.groupId, count: takers.length, requestId: requestIdOf(res) });
    res.status(204).end();
  };
}
