// What a league tells another group (docs/api.md, "Leagues"): a name, its weeks, its total, its rank
// and its crowns, under an id of its own. Never a member's name or figure, how many count, why a
// score is missing, or the group's id; and nothing says when someone stops counting.

import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createDayStore } from '../days/store.js';
import { createLeagueStore } from '../leagues/store.js';
import type { LeagueView } from '../leagues/view.js';
import type { Db } from '../people/db.js';
import { newPersonId } from '../people/ids.js';
import { memberIdOf, putSharing, removeMember, report, timeline } from './support/actions.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import { countIn, dayOf, everyone, inOneLeague, joinLeague, leagueMade, leagueSeen, rivals, ROOMY, teamOf, type Rivals } from './support/leagues.js';
import { agreedToMore, consented, inviteCodeIn, joined, startGroup, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { setClock } from './support/season.js';
import { call, inGroup } from './support/several.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());
beforeEach(() => db.reset());

const SHARING = { checkIns: true, dryDays: true, tellOnCheckIn: true };

async function start(): Promise<Harness> {
  const h = await harness(db, { tuning: ROOMY });
  setClock(h, '2027-01-05T10:00:00Z');
  return h;
}

/** Both groups in a league, with a dry day each and a session each for Lisbon's two, now the week after. */
async function playing(h: Harness): Promise<Rivals> {
  const groups = await rivals(h);
  await inOneLeague(h, groups);
  await dayOf(h, everyone(groups), '2027-01-05');
  await dayOf(h, [groups.lisbon.owner, groups.lisbon.member], '2027-01-05', true);
  setClock(h, '2027-01-12T10:00:00Z');
  return groups;
}

const raw = async (h: Harness, who: Someone, url = '/v1/leagues/current'): Promise<string> => (await call(h, who, 'GET', url)).body;

describe('what another group is told', () => {
  it("never holds the group's id, a member, a person or a number of people, in any league answer", async () => {
    const h = await start();
    const groups = await rivals(h);
    const { lisbon, madrid } = groups;
    const code = await leagueMade(h, lisbon.owner);
    const answers = [(await joinLeague(h, madrid.owner, code)).body];
    for (const who of everyone(groups)) await countIn(h, who);
    await dayOf(h, everyone(groups), '2027-01-05');
    setClock(h, '2027-01-11T12:00:00Z');
    await h.jobs();
    for (const who of [madrid.owner, madrid.member]) answers.push(await raw(h, who), JSON.stringify(await timeline(h, who)), await raw(h, who, '/v1/me/sharing'));
    const secrets = [lisbon.group.id, lisbon.owner.id, lisbon.member.id, await memberIdOf(h, lisbon.owner), await memberIdOf(h, lisbon.member), 'Sam', 'Bob', inviteCodeIn(lisbon.group)];
    for (const answer of answers) for (const secret of secrets) expect(answer).not.toContain(secret);
    const league = await leagueSeen(h, madrid.member);
    expect(Object.keys(teamOf(league, 'Lisbon Lads')).sort()).toEqual(['crowns', 'name', 'rank', 'teamId', 'total', 'weeks', 'you']);
    for (const who of everyone(groups)) {
      const ids = (await leagueSeen(h, who)).teams.map((team) => team.teamId);
      expect(ids).not.toContain(lisbon.group.id);
      expect(ids).not.toContain(madrid.group.id);
    }
  });

  it("is the same for a member of any team, but for which is theirs, and the maker's code and say", async () => {
    const h = await start();
    const groups = await playing(h);
    const seen = await Promise.all(
      everyone(groups).map(async (who) => {
        const league = await leagueSeen(h, who);
        expect(league.runs).toBe(who === groups.lisbon.owner);
        return JSON.stringify({ ...league, runs: false, code: null, teams: league.teams.map((team) => ({ ...team, you: false })) });
      }),
    );
    expect(new Set(seen).size).toBe(1);
    expect(teamOf(await leagueSeen(h, groups.madrid.member), 'Lisbon Lads').rank).toBe(1);
  });

  it('reads the same when someone steps back, turns a switch off or stops counting: the past goes too', async () => {
    const h = await start();
    const groups = await playing(h);
    const { lisbon, madrid } = groups;
    const marks = async (): Promise<string> => JSON.stringify(await timeline(h, madrid.member));
    const own = async (): Promise<string> => JSON.stringify((await timeline(h, lisbon.owner)).items.filter((item) => item.type?.startsWith('league')));
    const before = { table: await raw(h, madrid.member), madrid: await marks(), lisbon: await own() };
    const changes: readonly (readonly [() => Promise<unknown>, () => Promise<unknown>])[] = [
      [() => putSharing(h, lisbon.member, { ...SHARING, steppedBack: true }), () => putSharing(h, lisbon.member, { ...SHARING, steppedBack: false })],
      [() => putSharing(h, lisbon.member, { ...SHARING, dryDays: false }), () => putSharing(h, lisbon.member, SHARING)],
      [() => countIn(h, lisbon.member, false), () => countIn(h, lisbon.member)],
    ];
    const without = new Set<string>();
    for (const [off, on] of changes) {
      await off();
      const table = await raw(h, madrid.member);
      without.add(table);
      expect(teamOf((JSON.parse(table) as { league: LeagueView }).league, 'Lisbon Lads')).toMatchObject({ total: 0, weeks: [{ score: null }, { score: null }] });
      expect([await marks(), await own()]).toEqual([before.madrid, before.lisbon]);
      await on();
      expect(await raw(h, madrid.member)).toBe(before.table);
    }
    expect(without.size).toBe(1);
  });

  it('drops a member who leaves, is removed or is deleting everything, at once', async () => {
    const h = await start();
    const { lisbon, madrid } = await playing(h);
    const score = async (): Promise<unknown> => teamOf(await leagueSeen(h, madrid.owner), 'Lisbon Lads').weeks[0]?.score;
    await db.query('UPDATE people SET erasing_at = $2 WHERE id = $1', [lisbon.member.id, h.clock.now]);
    expect(await score()).toBeNull();
    await db.query('UPDATE people SET erasing_at = NULL WHERE id = $1', [lisbon.member.id]);
    expect(await score()).not.toBeNull();
    expect((await removeMember(h, lisbon.owner, await memberIdOf(h, lisbon.member))).statusCode).toBe(204);
    expect(await score()).toBeNull();
    expect((await db.query('SELECT count(*)::int AS n FROM league_counts')).rows).toEqual([{ n: 3 }]);
  });

  it('counts a person in two of its teams in both, and nothing says so', async () => {
    const h = await start();
    const groups = await rivals(h);
    const { lisbon, madrid } = groups;
    setClock(h, '2027-01-05T10:00:01Z');
    const ana = await consented(h, 'Ana');
    await agreedToMore(h, ana);
    for (const { group } of [lisbon, madrid]) {
      await joined(h, ana, inviteCodeIn(group));
      setClock(h, new Date(h.clock.now.getTime() + 1000).toISOString());
    }
    await inOneLeague(h, groups);
    await countIn(h, lisbon.owner, false);
    await countIn(h, madrid.owner, false);
    for (const { group } of [lisbon, madrid]) await countIn(h, ana, true, group);
    await dayOf(h, [ana], '2027-01-05', true);
    const league = await leagueSeen(h, ana, lisbon.group);
    expect(league.teams.map((team) => team.weeks[0]?.score)).toEqual([league.teams[0]?.weeks[0]?.score, league.teams[0]?.weeks[0]?.score]);
    expect(league.teams[0]?.weeks[0]?.score).toBeGreaterThan(0);
    expect(league.teams.filter((team) => team.you)).toHaveLength(1);
    expect((await leagueSeen(h, ana, madrid.group)).teams.find((team) => team.you)?.name).toBe('Madrid Mornings');
    expect(await raw(h, lisbon.member)).not.toContain('Ana');
  });
});

describe('Count me in', () => {
  it('is off until they choose, needs the wording that names it, and shows only in their own sharing', async () => {
    const h = await start();
    const { lisbon, madrid } = await rivals(h);
    const eve = await consented(h, 'Eve');
    await joined(h, eve, inviteCodeIn(lisbon.group));
    const put = (who: Someone, body: object) => call(h, who, 'PUT', '/v1/me/league-count', body);
    const league = async (who: Someone): Promise<unknown> => (await call(h, who, 'GET', '/v1/me/sharing')).json<{ league: unknown }>().league;
    expect(errorOf(await put(madrid.owner, { on: true })).code).toBe('no_league');
    await leagueMade(h, lisbon.owner);
    expect(await league(lisbon.member)).toBe(false);
    const held = await put(eve, { on: true });
    expect([held.statusCode, errorOf(held).code]).toEqual([403, 'more_consent_required']);
    expect((await put(eve, { on: false })).statusCode).toBe(204);
    expect((await put(lisbon.member, { on: 'yes' })).statusCode).toBe(400);
    for (let n = 0; n < 2; n += 1) expect((await put(lisbon.member, { on: true })).statusCode).toBe(204);
    expect(await league(lisbon.member)).toBe(true);
    const carried = await putSharing(h, lisbon.member, { ...SHARING, league: true });
    expect(carried.statusCode).toBe(400);
  });

  it('is asked again in a new league, and after leaving the group and coming back', async () => {
    const h = await start();
    const { lisbon } = await rivals(h);
    await leagueMade(h, lisbon.owner);
    await countIn(h, lisbon.member);
    await call(h, lisbon.owner, 'POST', '/v1/leagues/current/leave');
    await leagueMade(h, lisbon.owner);
    const sharing = async (): Promise<boolean> => (await call(h, lisbon.member, 'GET', '/v1/me/sharing')).json<{ league: boolean }>().league;
    expect(await sharing()).toBe(false);
    await countIn(h, lisbon.member);
    await call(h, lisbon.member, 'POST', '/v1/groups/current/leave');
    await joined(h, lisbon.member, inviteCodeIn(lisbon.group));
    expect(await sharing()).toBe(false);
  });
});

describe('a report of a team', () => {
  it("keeps its name as it stands and no more, for a team in one of the person's leagues only", async () => {
    const h = await start();
    const groups = await playing(h);
    const { lisbon, madrid } = groups;
    const { teamId } = teamOf(await leagueSeen(h, lisbon.owner), 'Madrid Mornings');
    const ask = (id: string) => report(h, lisbon.owner, { target: { type: 'team', id }, reason: 'offensive' });
    expect((await ask(teamId)).statusCode).toBe(201);
    expect((await ask(teamId.toUpperCase())).statusCode).toBe(200);
    const [row] = (await db.query('SELECT target, target_id, words, author_person_id, group_id FROM reports')).rows;
    expect(row).toEqual({ target: 'team', target_id: teamId, words: 'Madrid Mornings', author_person_id: null, group_id: lisbon.group.id });
    expect(JSON.stringify(h.webhook.posted)).not.toContain('Madrid');
    for (const id of [madrid.group.id, randomUUID()]) expect(errorOf(await ask(id)).code).toBe('item_not_found');
    const stranger = await consented(h, 'Zed');
    await startGroup(h, stranger);
    expect(errorOf(await report(h, stranger, { target: { type: 'team', id: teamId }, reason: 'other' })).code).toBe('item_not_found');
    expect((await call(h, lisbon.owner, 'POST', inGroup('/v1/reports', lisbon.group), { target: { type: 'team', id: 'x' }, reason: 'other' })).statusCode).toBe(400);
  });
});

describe('the reads of a table', () => {
  /** A database that counts what is asked of it. */
  const counting = (inner: Db): Readonly<{ db: Db; asked: () => number }> => {
    const asked: string[] = [];
    return { db: { ...inner, query: (text, params) => (asked.push(text), inner.query(text, params)) }, asked: () => asked.length };
  };

  async function league(teams: number, people: number): Promise<string> {
    const id = randomUUID();
    const at = new Date('2027-01-04T10:00:00Z');
    await db.query(`INSERT INTO leagues VALUES ($1, 'Big', '2027-01-04', 4, 'ABCDEF', $2, $3)`, [id, new Date('2027-01-11T10:00:00Z'), at]);
    for (let team = 0; team < teams; team += 1) {
      const [groupId, teamId] = [randomUUID(), randomUUID()];
      await db.query(`INSERT INTO groups (id, name, time_zone, created_at) VALUES ($1, $2, 'Europe/Lisbon', $3)`, [groupId, `Team ${team}`, at]);
      await db.query(`INSERT INTO seasons (id, group_id, starts_on, ends_on) VALUES ($1, $2, '2027-01-01', '2027-01-31')`, [randomUUID(), groupId]);
      await db.query('INSERT INTO league_teams (team_id, league_id, group_id, joined_as, joined_at) VALUES ($1, $2, $3, $4, $5)', [teamId, id, groupId, 'x', at]);
      for (let one = 0; one < people; one += 1) {
        const [personId, memberId] = [newPersonId(), randomUUID()];
        await db.query('INSERT INTO people (id, clerk_user_id, display_name, created_at) VALUES ($1, $2, $3, $4)', [personId, `user_${memberId}`, `P${one}`, at]);
        await db.query(`INSERT INTO members (id, group_id, person_id, role, joined_at) VALUES ($1, $2, $3, $4, $5)`, [memberId, groupId, personId, one === 0 ? 'owner' : 'member', at]);
        await db.query('INSERT INTO league_counts (member_id, team_id) VALUES ($1, $2)', [memberId, teamId]);
        await db.query(`INSERT INTO dry_days (member_id, day, answer, answered_at) SELECT $1, d::date, 'dry', $2 FROM generate_series('2027-01-04'::date, '2027-01-31', '1 day') d`, [memberId, at]);
      }
    }
    return id;
  }

  it('are as many for 8 teams of 20 as for 2 of 2', async () => {
    const asks: number[] = [];
    for (const [teams, people] of [[2, 2], [8, 20]] as const) {
      await db.reset();
      const id = await league(teams, people);
      const counted = counting(db);
      const store = createLeagueStore(counted.db, createDayStore(counted.db));
      const found = await store.byId(id);
      if (found === null) throw new Error('No league.');
      const table = await store.tableOf(found.league, found.teams, new Date('2027-01-31T20:00:00Z'));
      expect(table.teams).toHaveLength(teams);
      expect(table.teams[0]?.weeks.map((week) => week.score)).toEqual([70, 70, 70, 70]);
      asks.push(counted.asked());
    }
    expect(asks).toEqual([7, 7]);
  });
});
