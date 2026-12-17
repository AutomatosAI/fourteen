// Making, joining and leaving a league, and its owner taking a team out: each one transaction, under
// the locks of leagues/locks.ts, deciding on what it reads after them.
//
// A group plays one league at a time. One that has ended does not stand in the way: beginning or
// joining another moves the group on from it, and the old table keeps the team for the others. The
// database's own index (league_teams_one_current) holds the one place too.
//
// Joining is open until the league's first week is final on every team's clock, for up to 8 teams. A
// group whose place was taken from it may not come back to that league: its code answers it as one
// that does not exist, and the code changes when a team is taken out, so the one that team was given
// opens nothing for another group of the same owner either. Leaving and being taken out delete the team's "Count me in"s; a league that
// nobody plays any more is deleted.

import { randomUUID } from 'node:crypto';

import { z } from 'zod';

import { INVITE_LIFETIME_MS, newInviteCode, type InviteCode } from '../invites/codes.js';
import type { Db, Queryable } from '../people/db.js';
import { addDays, localDateOf, mondayOf } from '../scoring/calendar.js';
import { forgetTeam, joinedLines } from './lines.js';
import { lockEveryLine, lockGroups, ownsNow, type Asker } from './locks.js';
import {
  hasEnded,
  keeperOf,
  LEAGUE_COLUMNS,
  leagueById,
  leagueOfRow,
  placeOf,
  teamsOf,
  TEAMS_MAX,
  zonesOf,
  type League,
  type Team,
} from './read.js';
import { LeagueRefusal } from './refusal.js';
import { weekFinal } from './score.js';
import type { NewLeague } from './schemas.js';

const CODE_ATTEMPTS = 5;
const DAYS_PER_WEEK = 7;

type OwnGroup = Readonly<{ name: string; zone: string }>;
const GroupRow = z.object({ name: z.string(), time_zone: z.string() });

async function ownGroupOf(tx: Queryable, groupId: string): Promise<OwnGroup> {
  const found = await tx.query('SELECT name, time_zone FROM groups WHERE id = $1', [groupId]);
  if (found.rows[0] === undefined) throw new LeagueRefusal('no_group');
  const row = GroupRow.parse(found.rows[0]);
  return { name: row.name, zone: row.time_zone };
}

/** Refuses a group that plays a league now: one that has not ended. */
async function refuseUnlessFree(q: Queryable, groupId: string, at: Date): Promise<void> {
  const place = await placeOf(q, groupId);
  if (place === null) return;
  const league = await leagueById(q, place.leagueId);
  if (league !== null && !hasEnded(league, await teamsOf(q, league.id), at)) throw new LeagueRefusal('in_league');
}

/** The group's place in a league, with the ended one it was in moved on from. */
async function takePlace(tx: Queryable, leagueId: string, asker: Asker, name: string): Promise<void> {
  await tx.query(
    'UPDATE league_teams SET moved_on_at = $2 WHERE group_id = $1 AND left_at IS NULL AND moved_on_at IS NULL',
    [asker.groupId, asker.at],
  );
  await tx.query('INSERT INTO league_teams (team_id, league_id, group_id, joined_as, joined_at) VALUES ($1, $2, $3, $4, $5)', [
    randomUUID(),
    leagueId,
    asker.groupId,
    name,
    asker.at,
  ]);
}

async function insertLeague(tx: Queryable, ask: NewLeague, firstMonday: string, at: Date, makeCode: () => InviteCode): Promise<string> {
  for (let attempt = 0; attempt < CODE_ATTEMPTS; attempt += 1) {
    const id = randomUUID();
    const made = await tx.query(
      `INSERT INTO leagues (id, name, first_monday, weeks, code, code_expires_at, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (code) DO NOTHING RETURNING id`,
      [id, ask.name, firstMonday, ask.weeks, makeCode(), new Date(at.getTime() + INVITE_LIFETIME_MS), at],
    );
    if (made.rows.length > 0) return id;
  }
  throw new Error('No free league code was found.');
}

/** Begins a league with the asker's group as its first team. */
export function createLeague(db: Db, asker: Asker, ask: NewLeague, makeCode: () => InviteCode = newInviteCode): Promise<void> {
  return db.transaction(async (tx) => {
    await lockGroups(tx, asker.groupId, []);
    await ownsNow(tx, asker);
    await refuseUnlessFree(tx, asker.groupId, asker.at);
    await lockEveryLine(tx, [asker.groupId]);
    const group = await ownGroupOf(tx, asker.groupId);
    const thisMonday = mondayOf(localDateOf(asker.at, group.zone));
    const firstMonday = ask.starts === 'this_week' ? thisMonday : addDays(thisMonday, DAYS_PER_WEEK);
    const id = await insertLeague(tx, ask, firstMonday, asker.at, makeCode);
    await takePlace(tx, id, asker, group.name);
    await joinedLines(tx, [asker.groupId], { league: ask.name, team: group.name }, asker.at);
  });
}

/** The league a code opens for the group, its row locked. */
async function leagueByCode(tx: Queryable, code: InviteCode, asker: Asker): Promise<League> {
  const found = await tx.query(
    `SELECT ${LEAGUE_COLUMNS} FROM leagues l WHERE l.code = $1 AND l.code_expires_at > $2
        AND NOT EXISTS (SELECT 1 FROM league_teams t WHERE t.league_id = l.id AND t.group_id = $3 AND t.removed)
      FOR UPDATE OF l`,
    [code, asker.at, asker.groupId],
  );
  if (found.rows[0] === undefined) throw new LeagueRefusal('league_not_found');
  return leagueOfRow(found.rows[0]);
}

/** Why the league takes no more teams, if it does not. */
function refuseUnlessOpen(league: League, teams: readonly Team[], at: Date): void {
  if (keeperOf(teams) === null) throw new LeagueRefusal('league_not_found');
  if (weekFinal(league.firstMonday, zonesOf(teams), at)) throw new LeagueRefusal('league_started');
  if (teams.length >= TEAMS_MAX) throw new LeagueRefusal('league_full');
}

/** The asker's group joins the league of a code; a null code is one no league has. */
export function joinLeague(db: Db, asker: Asker, code: InviteCode | null): Promise<void> {
  return db.transaction(async (tx) => {
    await refuseUnlessFree(tx, asker.groupId, asker.at); // before the code: a group in a league learns nothing of another
    if (code === null) throw new LeagueRefusal('league_not_found');
    const league = await leagueByCode(tx, code, asker);
    const before = await teamsOf(tx, league.id);
    await lockGroups(tx, asker.groupId, before.map((team) => team.groupId));
    await ownsNow(tx, asker);
    await refuseUnlessFree(tx, asker.groupId, asker.at);
    const teams = await teamsOf(tx, league.id);
    refuseUnlessOpen(league, teams, asker.at);
    const groupIds = [...teams.map((team) => team.groupId), asker.groupId];
    await lockEveryLine(tx, groupIds);
    const group = await ownGroupOf(tx, asker.groupId);
    await takePlace(tx, league.id, asker, group.name);
    await joinedLines(tx, groupIds, { league: league.name, team: group.name }, asker.at);
  });
}

async function endPlace(tx: Queryable, teamId: string, at: Date, removed: boolean): Promise<void> {
  await tx.query('UPDATE league_teams SET left_at = $2, removed = $3 WHERE team_id = $1', [teamId, at, removed]);
  await tx.query('DELETE FROM league_counts WHERE team_id = $1', [teamId]);
}

/** Leagues nobody plays any more: every team has left, gone or moved on. */
const UNPLAYED = `DELETE FROM leagues l WHERE NOT EXISTS (
  SELECT 1 FROM league_teams t WHERE t.league_id = l.id AND t.left_at IS NULL AND t.moved_on_at IS NULL)`;

/** The asker's group leaves its league; nothing to do when it is in none. */
export function leaveLeague(db: Db, asker: Asker): Promise<void> {
  return db.transaction(async (tx) => {
    const place = await placeOf(tx, asker.groupId);
    if (place !== null) await leagueById(tx, place.leagueId, true);
    await lockGroups(tx, asker.groupId, []);
    await ownsNow(tx, asker);
    const now = await placeOf(tx, asker.groupId);
    // Another league by now means a change of this group's own landed in between: leave that to the next ask.
    if (place === null || now?.teamId !== place.teamId) return;
    await endPlace(tx, place.teamId, asker.at, false);
    await tx.query(`${UNPLAYED} AND l.id = $1`, [place.leagueId]);
  });
}

/** A new code in the place of the league's: the old one stops working, and its 7 days stay as they were. */
async function changeCode(tx: Queryable, leagueId: string, makeCode: () => InviteCode): Promise<void> {
  for (let attempt = 0; attempt < CODE_ATTEMPTS; attempt += 1) {
    const changed = await tx.query(
      'UPDATE leagues SET code = $2 WHERE id = $1 AND NOT EXISTS (SELECT 1 FROM leagues l WHERE l.code = $2) RETURNING id',
      [leagueId, makeCode()],
    );
    if (changed.rows.length > 0) return;
  }
  throw new Error('No free league code was found.');
}

/** The owner of the group that runs the league takes another team out of it, and its code changes. */
export function removeTeam(db: Db, asker: Asker, teamId: string, makeCode: () => InviteCode = newInviteCode): Promise<void> {
  return db.transaction(async (tx) => {
    const place = await placeOf(tx, asker.groupId);
    const league = place === null ? null : await leagueById(tx, place.leagueId, true);
    if (league === null) throw new LeagueRefusal('no_league');
    const before = await teamsOf(tx, league.id);
    await lockGroups(tx, asker.groupId, before.map((team) => team.groupId));
    await ownsNow(tx, asker);
    const teams = await teamsOf(tx, league.id);
    if (keeperOf(teams)?.groupId !== asker.groupId) throw new LeagueRefusal('owner_only');
    const gone = teams.find((team) => team.teamId === teamId);
    if (gone === undefined) throw new LeagueRefusal('team_not_found');
    if (gone.groupId === asker.groupId) throw new LeagueRefusal('own_team');
    const left = teams.filter((team) => team.teamId !== teamId);
    await lockEveryLine(tx, left.map((team) => team.groupId));
    await endPlace(tx, teamId, asker.at, true);
    await changeCode(tx, league.id, makeCode);
    await forgetTeam(tx, league, gone, left, asker.at);
  });
}

/** Deletes the leagues nobody plays any more (the last team's group was deleted): how many. */
export async function deleteUnplayed(db: Db): Promise<number> {
  return (await db.query(`${UNPLAYED} RETURNING l.id`)).rows.length;
}
