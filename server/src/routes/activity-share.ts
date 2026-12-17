// Steps and distance shared with a group (signed in, behind the consent gate). docs/api.md, "Steps
// and distance shared".
//
// PUT    /v1/me/activity-share/{kind}   { week, total, start? }  `kind` is `steps` or `distance`. The
//                                       week's total: its steps, or the metres of its sessions, for the
//                                       week of the current season whose first day is `week`. 200
//                                       { kind, week, total }. `start: true` (only the person's own tap)
//                                       turns the share on; without it, only a share that is on takes
//                                       a total: 409 not_sharing when it is off, and nothing is kept.
// DELETE /v1/me/activity-share/{kind}   turns it off: every total of the share goes at once. 204, also
//                                       when it was off.
//
// Each acts on the group `?group=` names (docs/api.md, "More than one group"); each group has its own
// switches, and a total goes only to the group named.
//
// In order: the kind and the body (400), the wording that names the share (403
// activity_consent_required, consent/activity.ts), the group (404 no_group), the week: one of the
// current season begun so far whose last day still takes answers (409 week_closed), then the share
// on (409 not_sharing). The log line holds the person, the group and the kind: never a total.

import type { Request, Response } from 'express';
import { z } from 'zod';

import { ACTIVITY_KINDS, type ActivityKind } from '../activity/store.js';
import { refuseWithoutActivityConsent } from '../consent/activity.js';
import type { AppDeps } from '../deps.js';
import { bodyOf } from '../http/body.js';
import { personOf } from '../http/consent-gate.js';
import { Failure, invalidRequest } from '../http/failure.js';
import { requestIdOf } from '../http/request-id.js';
import { localNowOf } from '../scoring/calendar.js';
import { isFinal, weeksSoFar } from '../scoring/weeks.js';
import type { GroupState } from '../groups/store.js';
import { MESSAGES } from '../strings.js';
import { mineOrRefuse } from './groups.js';
import { groupAskOf } from './which-group.js';

type Deps = Pick<AppDeps, 'groups' | 'consents' | 'activity' | 'log' | 'now'>;

/** The most a week's total may be: steps, or metres of sessions (2,000 km). */
export const TOTAL_MOST: Readonly<Record<ActivityKind, number>> = Object.freeze({ steps: 1_000_000, distance: 2_000_000 });

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const ShareBody = z.strictObject({
  week: z.string().regex(DATE),
  total: z.number().int().nonnegative(),
  start: z.literal(true).optional(),
});
const KindParam = z.enum(ACTIVITY_KINDS);

const notSharing = (): Failure => new Failure(409, 'not_sharing', MESSAGES.notSharing);
const weekClosed = (): Failure => new Failure(409, 'week_closed', MESSAGES.weekClosed);

function kindOf(req: Request): ActivityKind {
  const kind = KindParam.safeParse(req.params.kind);
  if (!kind.success) throw invalidRequest();
  return kind.data;
}

/** The week named, when it is one of the current season's begun so far and still takes answers. */
function openWeekOrRefuse(state: GroupState, week: string, now: Date): void {
  const local = localNowOf(now, state.timeZone);
  const found = weeksSoFar(state.season, local).find((one) => one.startsOn === week);
  if (found === undefined || isFinal(found, local)) throw weekClosed();
}

export function putActivityShare(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const kind = kindOf(req);
    const body = bodyOf(ShareBody, req);
    if (body.total > TOTAL_MOST[kind]) throw invalidRequest();
    const ask = groupAskOf(req);
    const person = personOf(res);
    await refuseWithoutActivityConsent(deps, person.id);
    const { state, me } = await mineOrRefuse(deps, person, ask);
    const now = deps.now();
    openWeekOrRefuse(state, body.week, now);
    const sent = { seasonId: state.season.id, week: body.week, total: body.total };
    if (!(await deps.activity.update(me.memberId, kind, sent, now, body.start === true))) throw notSharing();
    deps.log.info('activity_share.set', { person: person.id, group: state.id, kind, requestId: requestIdOf(res) });
    res.status(200).json({ kind, week: body.week, total: body.total });
  };
}

export function deleteActivityShare(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const kind = kindOf(req);
    const ask = groupAskOf(req);
    const person = personOf(res);
    const { state, me } = await mineOrRefuse(deps, person, ask);
    await deps.activity.remove(me.memberId, kind);
    deps.log.info('activity_share.removed', { person: person.id, group: state.id, kind, requestId: requestIdOf(res) });
    res.status(204).end();
  };
}
