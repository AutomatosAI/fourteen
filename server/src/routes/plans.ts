// Plans: who is in for a session today or tomorrow (signed in, behind the consent gate, in a group).
// docs/api.md, "Plans". They need no season: they work before and between seasons.
//
// PUT    /v1/plans/{date}   { part, type } → 204: the person's plan for the day, changed in place.
// DELETE /v1/plans/{date}   → 204: takes it back.
//
// Only today and tomorrow on the group's clock: any other day is 409 day_closed. The day's first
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
import { pushLater } from '../push/send.js';
import { addDays } from '../scoring/calendar.js';
import { CHECK_IN_TYPES, localNowOf } from '../scoring/index.js';
import { mineOrRefuse, type Mine } from './groups.js';

type Deps = Pick<AppDeps, 'chat' | 'groups' | 'now' | 'push' | 'log' | 'later'>;

const planBody = z.strictObject({
  part: z.enum(PLAN_PARTS),
  type: z
    .enum(CHECK_IN_TYPES)
    .nullable()
    .optional()
    .transform((value) => value ?? null),
});

type Planning = Mine & Readonly<{ date: string; tomorrow: boolean }>;

/** The person's group and an open day: today or tomorrow on the group's clock, else 409 day_closed. */
async function planningOrRefuse(deps: Deps, req: Request, res: Response): Promise<Planning> {
  const date = dateSchema.safeParse(req.params.date);
  if (!date.success) throw invalidRequest();
  const mine = await mineOrRefuse(deps, personOf(res));
  const today = localNowOf(deps.now(), mine.state.timeZone).date;
  const tomorrow = addDays(today, 1);
  if (date.data !== today && date.data !== tomorrow) throw dayClosed();
  return { ...mine, date: date.data, tomorrow: date.data === tomorrow };
}

async function pushFirst(deps: Deps, planning: Planning, lineId: string): Promise<void> {
  if (!planning.tomorrow || !sharingOf(planning.me).checkIns) return;
  if (!(await deps.push.store.claimDay(planning.state.id, planning.date, 'plan'))) return;
  pushLater(deps, { kind: 'plan', groupId: planning.state.id, by: planning.me.personId, itemId: lineId });
}

export function putPlan(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const body = bodyOf(planBody, req);
    const planning = await planningOrRefuse(deps, req, res);
    const data = { date: planning.date, part: body.part, type: body.type };
    const written = await deps.chat.plans.put(planning.state.id, planning.me.memberId, data, deps.now());
    if (written.created) await pushFirst(deps, planning, written.lineId);
    deps.log.info('plan.set', { person: planning.me.personId, group: planning.state.id, requestId: requestIdOf(res) });
    res.status(204).end();
  };
}

export function deletePlan(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const planning = await planningOrRefuse(deps, req, res);
    await deps.chat.plans.remove(planning.state.id, planning.me.memberId, planning.date, deps.now());
    deps.log.info('plan.removed', { person: planning.me.personId, group: planning.state.id, requestId: requestIdOf(res) });
    res.status(204).end();
  };
}
