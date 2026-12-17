// Leagues (signed in, behind the consent gate). docs/api.md, "Leagues". Each route acts on the group
// `?group=` names (routes/which-group.ts).
//
// POST   /v1/leagues                          { name, weeks, starts }: the group's owner begins one. 201.
// POST   /v1/leagues/join                     { code }: the group's owner joins another's. 200. A wrong
//                                             code counts with the wrong invite codes
//                                             (http/wrong-code-limit.ts).
// GET    /v1/leagues/current                  the group's league as its members see it, or null.
// POST   /v1/leagues/current/leave            the group's owner takes it out. 204, also in none.
// DELETE /v1/leagues/current/teams/{teamId}   the owner of the group that runs it takes a team out. 204.
// PUT    /v1/me/league-count                  { on }: "Count me in". 204. Turning it on needs the
//                                             wording that names it (403 more_consent_required).
//
// In order: the body and the path (400), the group (404 no_group), its owner where one is needed (403
// owner_only), then the league (leagues/changes.ts, which reads the owner again under its locks). A
// log line holds the group and the person: never a code, a name or a team's id.

import type { Request, Response } from 'express';
import { z } from 'zod';

import { refuseWithoutMoreConsent } from '../consent/more.js';
import type { AppDeps } from '../deps.js';
import { bodyOf } from '../http/body.js';
import { personOf } from '../http/consent-gate.js';
import { invalidRequest } from '../http/failure.js';
import { requestIdOf } from '../http/request-id.js';
import { inviteCodeOf } from '../invites/codes.js';
import { leagueChange } from '../leagues/failures.js';
import type { Asker } from '../leagues/locks.js';
import { createLeagueBody, joinLeagueBody, leagueCountBody } from '../leagues/schemas.js';
import { leagueViewOf, type LeagueView } from '../leagues/view.js';
import type { Membership } from '../groups/several.js';
import { membershipOrRefuse, mineOrRefuse, ownedOrRefuse } from './groups.js';
import { groupAskOf } from './which-group.js';

type Deps = Pick<AppDeps, 'leagues' | 'groups' | 'consents' | 'log' | 'now'>;

const TeamPath = z.object({ teamId: z.uuid() });

/** The group's league as this member of it sees it now, or null. */
async function viewFor(deps: Deps, membership: Membership): Promise<LeagueView | null> {
  const held = await deps.leagues.heldBy(membership.groupId);
  if (held === null) return null;
  const now = deps.now();
  return leagueViewOf(held, await deps.leagues.tableOf(held.league, held.teams, now), { owner: membership.role === 'owner', now });
}

/** The group the owner asks for, and who asks. */
async function askerOf(deps: Deps, req: Request, res: Response): Promise<Readonly<{ membership: Membership; asker: Asker }>> {
  const ask = groupAskOf(req);
  const person = personOf(res);
  const membership = await ownedOrRefuse(deps, person, ask);
  return { membership, asker: { groupId: membership.groupId, personId: person.id, at: deps.now() } };
}

function logged(deps: Deps, event: 'league.created' | 'league.joined' | 'league.left' | 'league.team_removed', asker: Asker, res: Response): void {
  deps.log.info(event, { group: asker.groupId, person: asker.personId, requestId: requestIdOf(res) });
}

export function postLeague(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const body = bodyOf(createLeagueBody, req);
    const { membership, asker } = await askerOf(deps, req, res);
    await leagueChange(deps.leagues.create(asker, body));
    logged(deps, 'league.created', asker, res);
    res.status(201).json({ league: await viewFor(deps, membership) });
  };
}

export function postLeagueJoin(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const body = bodyOf(joinLeagueBody, req);
    const { membership, asker } = await askerOf(deps, req, res);
    await leagueChange(deps.leagues.join(asker, inviteCodeOf(body.code)));
    logged(deps, 'league.joined', asker, res);
    res.status(200).json({ league: await viewFor(deps, membership) });
  };
}

export function getCurrentLeague(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const ask = groupAskOf(req);
    res.status(200).json({ league: await viewFor(deps, await membershipOrRefuse(deps, personOf(res), ask)) });
  };
}

export function postLeagueLeave(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const { asker } = await askerOf(deps, req, res);
    await leagueChange(deps.leagues.leave(asker));
    logged(deps, 'league.left', asker, res);
    res.status(204).end();
  };
}

export function deleteLeagueTeam(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const path = TeamPath.safeParse(req.params);
    if (!path.success) throw invalidRequest();
    const { asker } = await askerOf(deps, req, res);
    await leagueChange(deps.leagues.removeTeam(asker, path.data.teamId.toLowerCase()));
    logged(deps, 'league.team_removed', asker, res);
    res.status(204).end();
  };
}

export function putLeagueCount(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const { on } = bodyOf(leagueCountBody, req);
    const ask = groupAskOf(req);
    const person = personOf(res);
    if (on) await refuseWithoutMoreConsent(deps, person.id);
    const { state, me } = await mineOrRefuse(deps, person, ask);
    await leagueChange(deps.leagues.setCount({ memberId: me.memberId, groupId: state.id, on, at: deps.now() }));
    deps.log.info('league_count.set', { person: person.id, group: state.id, requestId: requestIdOf(res) });
    res.status(204).end();
  };
}
