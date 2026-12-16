// Share as percent (signed in, behind the consent gate). docs/api.md, "Share as percent".
//
// PUT    /v1/me/weight-share   { percent, start? }  the person's percent change in weight since the
//                              season's first day, from -30 to 30, one decimal at most: 200 { percent,
//                              counts }. `start: true` (only the person's own tap) turns sharing on, or
//                              brings it up to date; without it, only a share that is on is brought up
//                              to date: 409 not_sharing when none is, and nothing is kept.
// DELETE /v1/me/weight-share   stops sharing: the server's figures go at once. 204, also when nothing
//                              was shared.
//
// Each acts on the group `?group=` names (docs/api.md, "More than one group": 400 group_needed for a
// person in several who names none); each group has its own share, judged by its own season and clock.
//
// In order: the body and `?group=`'s shape (400), the wording that names the health figures (403
// health_consent_required, consent/health.ts), the group (404 no_group), the current season running
// (409 not_in_season), then a share on (409 not_sharing, weight/store.ts). The figure that counts is worked out in weight/counts.ts; the percent sent is
// never kept and never logged. The log line holds the person and the group only. Kilos are never sent.

import type { Request, Response } from 'express';
import { z } from 'zod';

import { refuseWithoutHealthConsent } from '../consent/health.js';
import type { AppDeps } from '../deps.js';
import { bodyOf } from '../http/body.js';
import { personOf } from '../http/consent-gate.js';
import { Failure, invalidRequest, notInSeason } from '../http/failure.js';
import { requestIdOf } from '../http/request-id.js';
import { weekOfDate } from '../scoring/weeks.js';
import { MESSAGES } from '../strings.js';
import { percentOf, tenthsOf } from '../weight/counts.js';
import { mineOrRefuse } from './groups.js';
import { groupAskOf } from './which-group.js';

type Deps = Pick<AppDeps, 'groups' | 'consents' | 'weights' | 'log' | 'now'>;

const ShareBody = z.strictObject({ percent: z.number(), start: z.literal(true).optional() });

const notSharing = (): Failure => new Failure(409, 'not_sharing', MESSAGES.notSharing);

export function putWeightShare(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const body = bodyOf(ShareBody, req);
    const tenths = tenthsOf(body.percent);
    if (tenths === null) throw invalidRequest();
    const ask = groupAskOf(req);
    const person = personOf(res);
    await refuseWithoutHealthConsent(deps, person.id);
    const { state, me } = await mineOrRefuse(deps, person, ask);
    const week = weekOfDate(state.season, state.today);
    if (week === null) throw notInSeason();
    const sent = { seasonId: state.season.id, week: week.startsOn, tenths };
    const share = await deps.weights.update(me.memberId, sent, deps.now(), body.start === true);
    if (share === null) throw notSharing();
    deps.log.info('weight_share.set', { person: person.id, group: state.id, requestId: requestIdOf(res) });
    res.status(200).json({ percent: percentOf(tenths), counts: percentOf(share.counts) });
  };
}

export function deleteWeightShare(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const ask = groupAskOf(req);
    const person = personOf(res);
    const { state, me } = await mineOrRefuse(deps, person, ask);
    await deps.weights.remove(me.memberId);
    deps.log.info('weight_share.removed', { person: person.id, group: state.id, requestId: requestIdOf(res) });
    res.status(204).end();
  };
}
