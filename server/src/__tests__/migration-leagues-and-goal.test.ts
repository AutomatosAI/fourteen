// The migration of leagues and the group's goal (migrations/1797724800002_fourteen-leagues-and-goal.sql),
// written straight in SQL with no server code in front: what each table refuses, what goes with what,
// and that its Down migration undoes it and its Up runs again.

import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { MIGRATIONS_DIR } from '../migrate.js';
import { newPersonId } from '../people/ids.js';
import { testDb, upSqlOf, type TestDb } from './support/pglite-db.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());
beforeEach(() => db.reset());

const FILE = '1797724800002_fourteen-leagues-and-goal.sql';
const TABLES = ['goal_shares', 'group_goals', 'league_counts', 'league_crowns', 'league_teams', 'leagues'];
const AT = new Date('2027-01-04T10:00:00.000Z');

const sqlOf = (): string => readFileSync(path.join(MIGRATIONS_DIR, FILE), 'utf8');
const downSqlOf = (content: string): string => content.slice(content.search(/^--\s*Down Migration/im));
const count = async (table: string): Promise<number> => (await db.query(`SELECT 1 FROM ${table}`)).rows.length;

type League = Readonly<{ name?: string; monday?: string; weeks?: number; code?: string }>;
const addLeague = async ({ name = 'Cup', monday = '2027-01-04', weeks = 4, code = 'ABCDEF' }: League = {}): Promise<string> => {
  const id = randomUUID();
  await db.query('INSERT INTO leagues (id, name, first_monday, weeks, code, code_expires_at, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7)', [
    id, name, monday, weeks, code, new Date(AT.getTime() + 1000), AT,
  ]);
  return id;
};

type World = Readonly<{ groupId: string; memberId: string; seasonId: string }>;
const addGroup = async (): Promise<World> => {
  const [groupId, memberId, seasonId, personId] = [randomUUID(), randomUUID(), randomUUID(), newPersonId()];
  await db.query(`INSERT INTO groups (id, name, time_zone, created_at) VALUES ($1, 'G', 'Europe/Lisbon', $2)`, [groupId, AT]);
  await db.query(`INSERT INTO seasons (id, group_id, starts_on, ends_on) VALUES ($1, $2, '2027-01-01', '2027-01-31')`, [seasonId, groupId]);
  await db.query('INSERT INTO people (id, clerk_user_id, created_at) VALUES ($1, $2, $3)', [personId, `user_${memberId}`, AT]);
  await db.query(`INSERT INTO members (id, group_id, person_id, role, joined_at) VALUES ($1, $2, $3, 'owner', $4)`, [memberId, groupId, personId, AT]);
  return { groupId, memberId, seasonId };
};
const addTeam = async (leagueId: string, groupId: string, teamId: string = randomUUID()): Promise<string> => {
  await db.query(`INSERT INTO league_teams (team_id, league_id, group_id, joined_as, joined_at) VALUES ($1, $2, $3, 'G', $4)`, [teamId, leagueId, groupId, AT]);
  return teamId;
};
const addGoal = (world: World, part: Readonly<{ title?: string; currency?: string; target?: number | null }> = {}) =>
  db.query('INSERT INTO group_goals (season_id, group_id, title, currency, target, set_at) VALUES ($1, $2, $3, $4, $5, $6)', [
    world.seasonId, world.groupId, part.title ?? 'Porto', part.currency ?? '€', part.target ?? null, AT,
  ]);

describe(FILE, () => {
  it('refuses a league with a wrong name, first day, length or code, and a code used before', async () => {
    const wrong: League[] = [{ name: '' }, { name: 'a\nb' }, { name: 'a'.repeat(41) }, { monday: '2027-01-05' }, { weeks: 5 }, { code: 'ABC0EF' }];
    for (const league of wrong) await expect(addLeague(league)).rejects.toThrow();
    await addLeague();
    await expect(addLeague()).rejects.toThrow(/leagues_code_key/);
  });

  it("holds a group to one league at a time, and a team's id apart from the group's", async () => {
    const { groupId } = await addGroup();
    const [first, second] = [await addLeague(), await addLeague({ code: 'GHJKMN' })];
    await expect(addTeam(first, groupId, groupId)).rejects.toThrow(/league_teams_own_id/);
    const teamId = await addTeam(first, groupId);
    await expect(addTeam(second, groupId)).rejects.toThrow(/league_teams_one_current/);
    await db.query('UPDATE league_teams SET moved_on_at = $2 WHERE team_id = $1', [teamId, AT]);
    await addTeam(second, groupId);
    await expect(db.query('UPDATE league_teams SET removed = true WHERE team_id = $1', [teamId])).rejects.toThrow(/league_teams_removed_left/);
  });

  it("takes a team and its counts with the group or the league, and a goal's figures with the goal or the season", async () => {
    const world = await addGroup();
    const teamId = await addTeam(await addLeague(), world.groupId);
    await db.query('INSERT INTO league_counts (member_id, team_id) VALUES ($1, $2)', [world.memberId, teamId]);
    await addGoal(world);
    const share = () => db.query('INSERT INTO goal_shares (member_id, season_id, amount, updated_at) VALUES ($1, $2, 5, $3)', [world.memberId, world.seasonId, AT]);
    await share();
    await db.query('DELETE FROM group_goals');
    expect(await count('goal_shares')).toBe(0);
    await addGoal(world);
    await share();
    await db.query('DELETE FROM groups');
    for (const table of TABLES.filter((name) => name !== 'leagues')) expect([table, await count(table)]).toEqual([table, 0]);
    expect(await count('leagues')).toBe(1);
  });

  it('refuses a goal with a wrong title, money or figure, a second one a season, and a figure with no goal', async () => {
    const world = await addGroup();
    for (const part of [{ title: '' }, { title: 'a'.repeat(41) }, { title: 'a\nb' }, { currency: '¥' }, { target: 0 }, { target: 100_001 }]) {
      await expect(addGoal(world, part)).rejects.toThrow();
    }
    const share = (amount: number) =>
      db.query('INSERT INTO goal_shares (member_id, season_id, amount, updated_at) VALUES ($1, $2, $3, $4)', [world.memberId, world.seasonId, amount, AT]);
    await expect(share(5)).rejects.toThrow(/foreign key/);
    await addGoal(world);
    await expect(addGoal(world)).rejects.toThrow(/group_goals_pkey/);
    for (const amount of [-1, 100_001]) await expect(share(amount)).rejects.toThrow(/goal_shares_amount_range/);
  });

  it('is undone by its Down migration, and runs again', async () => {
    const known = async (): Promise<number> =>
      (await db.query('SELECT 1 FROM information_schema.tables WHERE table_name = ANY($1::text[])', [TABLES])).rows.length;
    expect(await known()).toBe(TABLES.length);
    await db.pglite.exec(downSqlOf(sqlOf()));
    expect(await known()).toBe(0);
    await db.pglite.exec(upSqlOf(sqlOf()));
    expect(await known()).toBe(TABLES.length);
  });
});
