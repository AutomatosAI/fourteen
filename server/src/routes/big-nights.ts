// Big nights told to a group (signed in, behind the consent gate, in a group). docs/api.md, "Big
// nights". A night kept as "Just me" stays on the phone: no route takes one.
//
// GET    /v1/big-nights          → { nights: [{ date, kind, groupId }] }: the person's own told nights from
//                                today on, so a phone that lost its list (a sign-out, a new phone) can
//                                still say a group knows, and take it back.
// PUT    /v1/big-nights/{date}   { kind } → 204: tells the group `?group=` names. Needs the wording that
//                                names it (consent/more.ts).
// DELETE /v1/big-nights/{date}   → 204: takes it back, also when there was none.
//
// Telling goes to one group, chosen each time, as a pint press does: 400 group_needed for a person in
// several who names none. The date is today to 13 days ahead on that group's clock, else 409
// day_closed. One a person a date: told to another group, it leaves the first; so taking it back needs
// no group named. It is pushed to the group at 16:00 on the day (big-nights/jobs.ts), not here. The kind
// is never logged.

import type { Request, Response } from 'express';
import { z } from 'zod';

import { BIG_NIGHT_KINDS } from '../chat/ahead-data.js';
import { refuseWithoutMoreConsent } from '../consent/more.js';
import type { AppDeps } from '../deps.js';
import { bodyOf } from '../http/body.js';
import { personOf } from '../http/consent-gate.js';
import { dayClosed } from '../http/failure.js';
import { requestIdOf } from '../http/request-id.js';
import { addDays } from '../scoring/calendar.js';
import { localDateOf } from '../scoring/index.js';
import { dateParamOf } from './days.js';
import { mineOrRefuse } from './groups.js';
import { asRead, chosenOf, groupAskOf } from './which-group.js';

type Deps = Pick<AppDeps, 'chat' | 'consents' | 'groups' | 'log' | 'now'>;

/** A night may be told this many days ahead. */
export const BIG_NIGHT_DAYS_AHEAD = 13;

const nightBody = z.strictObject({ kind: z.enum(BIG_NIGHT_KINDS) });

export function getBigNights(deps: Deps) {
  return async (_req: Request, res: Response): Promise<void> => {
    const at = deps.now();
    const own = await deps.chat.bigNights.ownOf(personOf(res).id);
    const nights = own
      .filter((night) => night.date >= localDateOf(at, night.zone))
      .map(({ date, kind, groupId }) => ({ date, kind, groupId }));
    res.status(200).json({ nights });
  };
}

export function putBigNight(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const { kind } = bodyOf(nightBody, req);
    const date = dateParamOf(req);
    const ask = groupAskOf(req);
    const person = personOf(res);
    await refuseWithoutMoreConsent(deps, person.id);
    const { state, me } = await mineOrRefuse(deps, person, ask);
    const at = deps.now();
    const today = localDateOf(at, state.timeZone);
    if (date < today || date > addDays(today, BIG_NIGHT_DAYS_AHEAD)) throw dayClosed();
    await deps.chat.bigNights.tell({ personId: person.id, groupId: state.id, memberId: me.memberId, date, kind }, at);
    deps.log.info('big_night.told', { person: person.id, group: state.id, requestId: requestIdOf(res) });
    res.status(204).end();
  };
}

export function deleteBigNight(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const date = dateParamOf(req);
    const ask = groupAskOf(req);
    const person = personOf(res);
    const memberships = await deps.groups.membershipsOf(person.id);
    chosenOf(memberships, asRead(ask)); // 404 no_group in none, or for a group named that is not theirs
    await deps.chat.bigNights.takeBack(memberships, date, deps.now());
    deps.log.info('big_night.removed', { person: person.id, requestId: requestIdOf(res) });
    res.status(204).end();
  };
}
