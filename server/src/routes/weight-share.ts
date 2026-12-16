// Share as percent (signed in, behind the consent gate). docs/api.md, "Share as percent".
//
// PUT    /v1/me/weight-share   { percent }  the person's percent change in weight since the season's
//                              first day, from -30 to 30, one decimal at most: 200 { percent, counts }.
//                              It turns sharing on; each later one brings it up to date.
// DELETE /v1/me/weight-share   stops sharing: the server's figures go at once. 204, also when nothing
//                              was shared.
//
// In order: the body (400), the wording that names the health figures (403
// health_consent_required, consent/health.ts), the group (404 no_group), the current season running
// (409 not_in_season). The figure that counts is worked out in weight/counts.ts; the percent sent is
// never kept and never logged. The log line holds the person and the group only. Kilos are never sent.

import type { Request, Response } from 'express';
import { z } from 'zod';

import { refuseWithoutHealthConsent } from '../consent/health.js';
import type { AppDeps } from '../deps.js';
import { bodyOf } from '../http/body.js';
import { personOf } from '../http/consent-gate.js';
import { invalidRequest, notInSeason } from '../http/failure.js';
import { requestIdOf } from '../http/request-id.js';
import { weekOfDate } from '../scoring/weeks.js';
import { percentOf, tenthsOf } from '../weight/counts.js';
import { mineOrRefuse } from './groups.js';

type Deps = Pick<AppDeps, 'groups' | 'consents' | 'weights' | 'log' | 'now'>;

const ShareBody = z.strictObject({ percent: z.number() });

export function putWeightShare(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const tenths = tenthsOf(bodyOf(ShareBody, req).percent);
    if (tenths === null) throw invalidRequest();
    const person = personOf(res);
    await refuseWithoutHealthConsent(deps, person.id);
    const { state, me } = await mineOrRefuse(deps, person);
    const week = weekOfDate(state.season, state.today);
    if (week === null) throw notInSeason();
    const share = await deps.weights.update(me.memberId, { seasonId: state.season.id, week: week.startsOn, tenths }, deps.now());
    deps.log.info('weight_share.set', { person: person.id, group: state.id, requestId: requestIdOf(res) });
    res.status(200).json({ percent: percentOf(tenths), counts: percentOf(share.counts) });
  };
}

export function deleteWeightShare(deps: Deps) {
  return async (_req: Request, res: Response): Promise<void> => {
    const person = personOf(res);
    const { state, me } = await mineOrRefuse(deps, person);
    await deps.weights.remove(me.memberId);
    deps.log.info('weight_share.removed', { person: person.id, group: state.id, requestId: requestIdOf(res) });
    res.status(204).end();
  };
}
