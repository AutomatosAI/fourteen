// The league calls (docs/api.md, Leagues) through the one client, each answer parsed by zod. The
// client given is the group's (src/group/use-on-screen.ts useGroupClient): `?group=` names the group.
// Plain functions over an ApiClient, so the tests run them over a fake server.

import type { ApiClient } from '../api/client';
import { tidy } from '../lib/typed-names';
import { leagueRoutes } from './routes';
import {
  LeagueAnswerSchema,
  LeagueMadeSchema,
  type League,
  type LeagueStart,
  type LeagueWeeks,
} from './schemas';

export async function readLeague(client: ApiClient): Promise<League | null> {
  const answer = await client.request(leagueRoutes.current, { schema: LeagueAnswerSchema });
  return answer.league;
}

export type NewLeague = Readonly<{ name: string; weeks: LeagueWeeks; starts: LeagueStart }>;

export async function startLeague(client: ApiClient, league: NewLeague): Promise<League> {
  const answer = await client.request(leagueRoutes.start, {
    body: { name: tidy(league.name), weeks: league.weeks, starts: league.starts },
    schema: LeagueMadeSchema,
  });
  return answer.league;
}

export async function joinLeague(client: ApiClient, code: string): Promise<League> {
  const answer = await client.request(leagueRoutes.join, {
    body: { code },
    schema: LeagueMadeSchema,
  });
  return answer.league;
}

export function leaveLeague(client: ApiClient): Promise<void> {
  return client.request(leagueRoutes.leave);
}

export function takeTeamOut(client: ApiClient, teamId: string): Promise<void> {
  return client.request(leagueRoutes.takeOut, { params: { teamId } });
}

/** "Count me in": a yes or a no for this group, and nothing else. */
export function countInLeague(client: ApiClient, on: boolean): Promise<void> {
  return client.request(leagueRoutes.count, { body: { on } });
}
