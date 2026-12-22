// The league crown (docs/api.md, "Leagues"): a job the server runs every minute (jobs.ts), with the
// clock as an argument.
//
// A league week is final at Monday noon on its last team's clock. Its crown then goes to the top team
// score of that week, a tie sharing it: one `league_crown` line in every team's timeline, and one push
// to the members of the teams that took it (a person in two of them is pushed once). A week in
// which no team scored, or with one team left, has none.
//
// The claim is the week's row in league_crowns, written in the lines' own transaction, so a job run
// twice, or on two servers, gives a crown once; it is written for a week with no crown too, so such a
// week is never worked out again. A crown that goes to other teams without what was read from Health
// Connect marks its lines, so no coach is given them (chat/audience.ts). The lines are what was true when it was given: the table
// (GET /v1/leagues/current) is worked out live, as the boards are. Weeks missed while no server ran
// each get their line; only the latest is pushed. One league's failure never stops the others.

import { z } from 'zod';

import type { AppDeps } from '../deps.js';
import { errorKindOf } from '../logger.js';
import type { Db } from '../people/db.js';
import { sendPushOnce } from '../push/send.js';
import { crownLine } from './lines.js';
import { lockEveryLine, lockGroups } from './locks.js';
import { leagueById, teamsOf, type League, type Team } from './read.js';
import type { LeagueTable } from './score.js';

const DAY_MS = 86_400_000;
const ISO_DATE = 10;
const IdRow = z.object({ id: z.string() });
const MondayRow = z.object({ monday: z.string() });

/** A crown's line in the timeline of a team that took it. */
export type Crowned = Readonly<{ groupId: string; itemId: string }>;

/** The leagues with a week over somewhere (it is the next day on the first clock on earth) and not given yet. */
export async function leaguesDue(db: Db, at: Date): Promise<string[]> {
  const found = await db.query(
    `SELECT l.id FROM leagues l
      WHERE EXISTS (SELECT 1 FROM generate_series(0, l.weeks - 1) AS n
                     WHERE l.first_monday + (n + 1) * 7 <= $1::date
                       AND NOT EXISTS (SELECT 1 FROM league_crowns c WHERE c.league_id = l.id AND c.week_monday = l.first_monday + n * 7))
      ORDER BY l.id`,
    [new Date(at.getTime() + DAY_MS).toISOString().slice(0, ISO_DATE)],
  );
  return found.rows.map((row) => IdRow.parse(row).id);
}

export async function weeksGiven(db: Db, leagueId: string): Promise<ReadonlySet<string>> {
  const found = await db.query('SELECT week_monday::text AS monday FROM league_crowns WHERE league_id = $1', [leagueId]);
  return new Set(found.rows.map((row) => MondayRow.parse(row).monday));
}

export type CrownAsk = Readonly<{ leagueId: string; week: string; /** The teamIds that took it; none for no crown. */ teams: readonly string[]; /** It rests on Health Connect. */ healthConnect?: boolean; at: Date }>;

/** Gives a week's crown, once: the lines of the teams that took it, or null when it was given already. */
export function giveCrown(db: Db, { leagueId, week, teams: winners, healthConnect = false, at }: CrownAsk): Promise<readonly Crowned[] | null> {
  return db.transaction(async (tx) => {
    if ((await leagueById(tx, leagueId, true)) === null) return null;
    const claimed = await tx.query(
      'INSERT INTO league_crowns (league_id, week_monday, given_at) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING league_id',
      [leagueId, week, at],
    );
    if (claimed.rows.length === 0) return null;
    await lockGroups(tx, null, (await teamsOf(tx, leagueId)).map((team) => team.groupId));
    const teams = await teamsOf(tx, leagueId);
    const won = teams.filter((team) => winners.includes(team.teamId));
    const names = won.map((team) => team.name);
    if (names.length === 0) return [];
    await tx.query('UPDATE league_crowns SET winners = $3 WHERE league_id = $1 AND week_monday = $2', [
      leagueId,
      week,
      JSON.stringify(Object.fromEntries(won.map((team) => [team.teamId, team.name]))),
    ]);
    await lockEveryLine(tx, teams.map((team) => team.groupId));
    const crowned: Crowned[] = [];
    for (const team of teams) {
      const itemId = await crownLine(tx, team.groupId, { week, teams: names, ...(healthConnect ? { healthConnect } : {}) }, at);
      if (itemId !== null && winners.includes(team.teamId)) crowned.push({ groupId: team.groupId, itemId });
    }
    return crowned;
  });
}

type CrownDeps = Pick<AppDeps, 'leagues' | 'groups' | 'push' | 'later' | 'log' | 'now'>;

async function giveCrownsOf(deps: CrownDeps, league: League, teams: readonly Team[], now: Date): Promise<void> {
  const weeks = await deps.leagues.weeksToGive(league, teams, now);
  if (weeks.length === 0) return;
  const { table, forCoach } = await deps.leagues.tablesOf(league, teams, now);
  const winnersIn = (from: LeagueTable, week: string): readonly string[] => from.crowns.find((crown) => crown.week === week)?.teams ?? [];
  for (const week of weeks) {
    const winners = winnersIn(table, week);
    const healthConnect = [...winners].sort().join() !== [...winnersIn(forCoach, week)].sort().join();
    const crowned = await deps.leagues.giveCrown({ leagueId: league.id, week, teams: winners, healthConnect, at: now });
    if (crowned === null || crowned.length === 0) continue;
    deps.log.info('league_crown.written', { count: crowned.length });
    if (week !== weeks.at(-1)) continue;
    await sendPushOnce(deps, crowned.map(({ groupId, itemId }) => ({ kind: 'league_crown', groupId, itemId })));
  }
}

/** One run of the job at `now`. */
export async function giveLeagueCrowns(deps: CrownDeps, now: Date): Promise<void> {
  for (const leagueId of await deps.leagues.leaguesDue(now)) {
    try {
      const found = await deps.leagues.byId(leagueId);
      if (found !== null) await giveCrownsOf(deps, found.league, found.teams, now);
    } catch (error) {
      deps.log.error('job.failed', { call: 'league-crown', kind: errorKindOf(error) });
    }
  }
  await deps.leagues.deleteUnplayed();
}
