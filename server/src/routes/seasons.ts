// The owner's seasons (signed in, behind the consent gate). docs/api.md, "A season that starts any
// day", has the shapes.
//
// POST /v1/groups/current/seasons             adds a season: the warm-up, or the next one.
// PUT  /v1/groups/current/seasons/{id}/dates  moves a season that has not started.
//
// Both answer the group as GET /v1/groups/current does. A season that begins today on the group's
// clock gets its `season` line at once; one that begins later gets it from the job
// (groups/season-lines.ts). Dates are never logged: a line holds the group's id and the person's.

import type { Request, Response } from 'express';

import type { AppDeps } from '../deps.js';
import { bodyOf } from '../http/body.js';
import { personOf } from '../http/consent-gate.js';
import {
  invalidRequest,
  ownerOnly,
  seasonNotFound,
  seasonOverlaps,
  seasonStarted,
  seasonWaiting,
  type Failure,
} from '../http/failure.js';
import { requestIdOf } from '../http/request-id.js';
import { SeasonRefusal, type SeasonChange, type SeasonRefusalReason } from '../groups/season-changes.js';
import { newSeasonBody, seasonDatesBody } from '../groups/schemas.js';
import { ownedOrRefuse, viewFor } from './groups.js';

type Deps = Pick<AppDeps, 'groups' | 'chat' | 'inviteLinkBase' | 'log' | 'now'>;

const REFUSALS: Readonly<Record<SeasonRefusalReason, () => Failure>> = {
  owner_only: ownerOnly,
  before_today: invalidRequest,
  season_overlaps: seasonOverlaps,
  season_waiting: seasonWaiting,
  season_started: seasonStarted,
  season_not_found: seasonNotFound,
};

/** A change's refusal as the failure the app is answered with; anything else is thrown on. */
async function refusedOr(change: Promise<SeasonChange>): Promise<SeasonChange> {
  try {
    return await change;
  } catch (error) {
    throw error instanceof SeasonRefusal ? REFUSALS[error.reason]() : error;
  }
}

/** A season the owner added that begins today gets its line now (the job would, within a minute). */
async function lineIfBegun(deps: Deps, groupId: string, change: SeasonChange, at: Date): Promise<void> {
  const { season, today } = change;
  if (season.addedAt === null || season.startsOn !== today) return;
  const written = await deps.chat.events.seasonLine(groupId, { startsOn: season.startsOn, endsOn: season.endsOn }, at);
  if (written) deps.log.info('season.begun', { group: groupId });
}

export function postSeason(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const body = bodyOf(newSeasonBody, req);
    const person = personOf(res);
    const membership = await ownedOrRefuse(deps, person);
    const at = deps.now();
    const change = await refusedOr(deps.groups.addSeason(membership.groupId, person.id, body, at));
    deps.log.info('season.added', { group: membership.groupId, person: person.id, requestId: requestIdOf(res) });
    await lineIfBegun(deps, membership.groupId, change, at);
    res.status(201).json({ group: await viewFor(deps, person, membership.groupId) });
  };
}

export function putSeasonDates(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const dates = bodyOf(seasonDatesBody, req);
    const person = personOf(res);
    const membership = await ownedOrRefuse(deps, person);
    const at = deps.now();
    const move = { seasonId: String(req.params.id), dates };
    const change = await refusedOr(deps.groups.moveSeason(membership.groupId, person.id, move, at));
    deps.log.info('season.moved', { group: membership.groupId, person: person.id, requestId: requestIdOf(res) });
    await lineIfBegun(deps, membership.groupId, change, at);
    res.status(200).json({ group: await viewFor(deps, person, membership.groupId) });
  };
}
