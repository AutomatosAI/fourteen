// Leagues through the real routes (docs/api.md, "Leagues"): making one, joining by its code, reading it,
// leaving, and its owner taking a team out; who is told what, and what each refusal says. The
// privacy rules are in leagues-privacy.test.ts, the crown's job in leagues-crown.test.ts.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { LeagueView } from '../leagues/view.js';
import { timeline } from './support/actions.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import { countIn, inOneLeague, joinLeague, LEAGUE, leagueMade, leagueOf, leagueSeen, pairOf, rivals, ROOMY, teamOf } from './support/leagues.js';
import { startGroup, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { setClock } from './support/season.js';
import { call, inGroup, LISBON, memberIn } from './support/several.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());
beforeEach(() => db.reset());

async function start(iso = '2027-01-05T10:00:00Z', tuning: object = ROOMY): Promise<Harness> {
  const h = await harness(db, { tuning });
  setClock(h, iso);
  return h;
}

const leagueLines = async (h: Harness, who: Someone) =>
  (await timeline(h, who)).items.filter((item) => item.type === 'league').map((item) => item.data);
const refused = async (answer: ReturnType<typeof call>): Promise<[number, string]> => {
  const made = await answer;
  return [made.statusCode, errorOf(made).code];
};

describe('POST /v1/leagues', () => {
  it('begins one for the owner: its shape, its code, and a line in the group', async () => {
    const h = await start();
    const { lisbon } = await rivals(h);
    const answer = await call(h, lisbon.owner, 'POST', '/v1/leagues', LEAGUE);
    expect(answer.statusCode).toBe(201);
    const { league } = answer.json<{ league: LeagueView }>();
    const teamId = league.teams[0]?.teamId ?? '';
    expect(league.code).toMatch(/^[A-Z2-9]{6}$/);
    expect(league).toEqual({
      id: league.id,
      name: 'Office Cup',
      weeks: 4,
      firstWeek: '2027-01-04',
      state: 'running',
      runs: true,
      code: league.code,
      teams: [{ teamId, name: 'Lisbon Lads', you: true, total: 0, rank: 1, crowns: 0, weeks: [{ week: '2027-01-04', score: null }] }],
      crowns: [],
    });
    expect(await leagueLines(h, lisbon.member)).toEqual([{ league: 'Office Cup', team: 'Lisbon Lads' }]);
  });

  it("starts this week or next by the group's own clock, and is before until then", async () => {
    // 23:30 UTC on Sunday is Monday in Madrid and still Sunday in Lisbon.
    const h = await start('2027-01-10T23:30:00Z');
    const { lisbon, madrid } = await rivals(h);
    await leagueMade(h, lisbon.owner);
    expect((await leagueSeen(h, lisbon.owner)).firstWeek).toBe('2027-01-04');
    await leagueMade(h, madrid.owner, { ...LEAGUE, starts: 'next_week' });
    expect(await leagueSeen(h, madrid.owner)).toMatchObject({ firstWeek: '2027-01-18', state: 'before', teams: [{ weeks: [] }] });
  });

  it('is the owner’s alone, one at a time, with a name by a group’s rule and 4, 6 or 8 weeks', async () => {
    const h = await start();
    const { lisbon } = await rivals(h);
    expect(await refused(call(h, lisbon.member, 'POST', '/v1/leagues', LEAGUE))).toEqual([403, 'owner_only']);
    for (const body of [{ ...LEAGUE, weeks: 5 }, { ...LEAGUE, name: ' ' }, { ...LEAGUE, name: 'a\nb' }, { ...LEAGUE, starts: 'later' }, { ...LEAGUE, code: 'ABCDEF' }]) {
      expect(await refused(call(h, lisbon.owner, 'POST', '/v1/leagues', body))).toEqual([400, 'invalid_request']);
    }
    await leagueMade(h, lisbon.owner);
    expect(await refused(call(h, lisbon.owner, 'POST', '/v1/leagues', LEAGUE))).toEqual([409, 'in_league']);
  });
});

describe('POST /v1/leagues/join', () => {
  it('puts another group in it by its code, typed in any case, and tells both groups', async () => {
    const h = await start();
    const { lisbon, madrid } = await rivals(h);
    const code = await leagueMade(h, lisbon.owner);
    const answer = await joinLeague(h, madrid.owner, code.toLowerCase());
    expect(answer.statusCode).toBe(200);
    const league = answer.json<{ league: { code: string | null; teams: { name: string; you: boolean }[] } }>().league;
    expect(league.code).toBeNull();
    expect(league.teams.map(({ name, you }) => [name, you])).toEqual([['Lisbon Lads', false], ['Madrid Mornings', true]]);
    const told = { league: 'Office Cup', team: 'Madrid Mornings' };
    expect(await leagueLines(h, madrid.member)).toEqual([told]);
    expect(await leagueLines(h, lisbon.member)).toContainEqual(told);
  });

  it('answers a code that is wrong, misshapen, 7 days old or of a league nobody plays the same way', async () => {
    const h = await start('2027-01-05T10:00:00Z');
    const { lisbon, madrid } = await rivals(h);
    const code = await leagueMade(h, lisbon.owner, { ...LEAGUE, starts: 'next_week' });
    const texts = new Set<string>();
    const ask = async (value: string): Promise<void> => {
      const answer = await joinLeague(h, madrid.owner, value);
      expect(answer.statusCode).toBe(404);
      expect(errorOf(answer).code).toBe('league_not_found');
      texts.add(errorOf(answer).message);
    };
    for (const wrong of ['ZZZZZZ', 'no', '']) await ask(wrong);
    setClock(h, '2027-01-12T10:00:00Z'); // its 7 days are up, though its first week has only begun
    await ask(code);
    expect((await leagueSeen(h, lisbon.owner)).code).toBeNull();
    setClock(h, '2027-01-12T09:59:00Z');
    expect((await leagueSeen(h, lisbon.owner)).code).toBe(code);
    expect((await call(h, lisbon.owner, 'POST', '/v1/leagues/current/leave')).statusCode).toBe(204);
    await ask(code);
    expect(texts.size).toBe(1);
  });

  it("closes once the first week is final on every team's clock", async () => {
    const h = await start('2027-01-05T10:00:00Z');
    const { lisbon, madrid } = await rivals(h);
    const code = await leagueMade(h, lisbon.owner);
    setClock(h, '2027-01-11T12:00:00Z');
    expect((await leagueSeen(h, lisbon.owner)).code).toBeNull();
    expect(await refused(joinLeague(h, madrid.owner, code))).toEqual([409, 'league_started']);
    setClock(h, '2027-01-11T11:59:00Z');
    expect((await joinLeague(h, madrid.owner, code)).statusCode).toBe(200);
  });

  it('holds 8 teams: of two owners after the last place, one gets it', async () => {
    const h = await start();
    const { lisbon } = await rivals(h);
    const code = await leagueMade(h, lisbon.owner);
    const pairs = [];
    for (let n = 2; n <= 9; n += 1) pairs.push(await pairOf(h, [`Owner ${n}`, `Other ${n}`], { ...LISBON, name: `Team ${n}` }));
    for (const pair of pairs.slice(0, 6)) expect((await joinLeague(h, pair.owner, code)).statusCode).toBe(200);
    const last = await Promise.all(pairs.slice(6).map((pair) => joinLeague(h, pair.owner, code)));
    expect(last.map((answer) => answer.statusCode).sort()).toEqual([200, 409]);
    expect(last.filter((answer) => answer.statusCode === 409).map((answer) => errorOf(answer).code)).toEqual(['league_full']);
    expect((await leagueSeen(h, lisbon.owner)).teams).toHaveLength(8);
  });

  it('lets a group into one league only, when it asks for two at once or asks again', async () => {
    const h = await start();
    const { lisbon, madrid } = await rivals(h);
    const third = await pairOf(h, ['Eve', 'Fay'], { ...LISBON, name: 'Third' });
    const codes = [await leagueMade(h, lisbon.owner), await leagueMade(h, third.owner)];
    const both = await Promise.all(codes.map((code) => joinLeague(h, madrid.owner, code)));
    expect(both.map((answer) => answer.statusCode).sort()).toEqual([200, 409]);
    // In a league, a code tells the owner nothing: a real one and a wrong one are answered alike.
    for (const code of [...codes, 'ZZZZZZ']) expect(await refused(joinLeague(h, madrid.owner, code))).toEqual([409, 'in_league']);
    expect(await refused(joinLeague(h, madrid.member, codes[0] ?? ''))).toEqual([403, 'owner_only']);
  });

  it('counts a wrong code in the limit invites have, and a right one in neither', async () => {
    const h = await start('2027-01-05T10:00:00Z', { ...ROOMY, wrongCodesPerPerson: 3 });
    const { lisbon, madrid } = await rivals(h);
    const code = await leagueMade(h, lisbon.owner);
    for (const wrong of ['ZZZZZZ', 'YYYYYY']) expect((await joinLeague(h, madrid.owner, wrong)).statusCode).toBe(404);
    expect((await call(h, madrid.owner, 'GET', '/v1/invites/XXXXXX')).statusCode).toBe(404);
    const held = await joinLeague(h, madrid.owner, code);
    expect([held.statusCode, errorOf(held).code]).toEqual([429, 'limit_reached']);
    expect(Number(held.headers['retry-after'])).toBeGreaterThan(0);
    expect((await call(h, madrid.owner, 'GET', `/v1/invites/${lisbon.group.invite?.code ?? ''}`)).statusCode).toBe(429);
  });
});

describe('leaving a league', () => {
  it('is the owner’s: the team goes from the table with its counts, quietly, and once', async () => {
    const h = await start();
    const groups = await rivals(h);
    await inOneLeague(h, groups);
    const { lisbon, madrid } = groups;
    const before = (await timeline(h, lisbon.owner)).items.length;
    expect(await refused(call(h, madrid.member, 'POST', '/v1/leagues/current/leave'))).toEqual([403, 'owner_only']);
    for (let n = 0; n < 2; n += 1) expect((await call(h, madrid.owner, 'POST', '/v1/leagues/current/leave')).statusCode).toBe(204);
    expect(await leagueOf(h, madrid.member)).toBeNull();
    expect((await leagueSeen(h, lisbon.owner)).teams.map((team) => team.name)).toEqual(['Lisbon Lads']);
    expect((await timeline(h, lisbon.owner)).items).toHaveLength(before);
    expect((await db.query('SELECT count(*)::int AS n FROM league_counts')).rows).toEqual([{ n: 2 }]);
  });

  it('deletes a league nobody plays any more', async () => {
    const h = await start();
    const groups = await rivals(h);
    await inOneLeague(h, groups);
    for (const owner of [groups.madrid.owner, groups.lisbon.owner]) await call(h, owner, 'POST', '/v1/leagues/current/leave');
    for (const table of ['leagues', 'league_teams', 'league_counts']) expect((await db.query(`SELECT 1 FROM ${table}`)).rows).toEqual([]);
  });

  it('passes the league to the next team when the one that made it leaves, or its group is deleted', async () => {
    const h = await start();
    const groups = await rivals(h);
    const code = await inOneLeague(h, groups);
    const { lisbon, madrid } = groups;
    expect(await leagueSeen(h, madrid.owner)).toMatchObject({ runs: false, code: null });
    for (const who of [lisbon.member, lisbon.owner]) await call(h, who, 'POST', '/v1/groups/current/leave');
    const left = await leagueSeen(h, madrid.owner);
    expect(left).toMatchObject({ runs: true, code, teams: [{ name: 'Madrid Mornings', you: true }] });
    expect(await leagueSeen(h, madrid.member)).toMatchObject({ runs: false, code: null });
  });

  it('shows the code and gives the say to whoever owns the group now', async () => {
    const h = await start();
    const groups = await rivals(h);
    const code = await inOneLeague(h, groups);
    const { lisbon, madrid } = groups;
    const teamId = teamOf(await leagueSeen(h, lisbon.member), 'Madrid Mornings').teamId;
    expect(await refused(call(h, lisbon.member, 'DELETE', `/v1/leagues/current/teams/${teamId}`))).toEqual([403, 'owner_only']);
    expect((await call(h, lisbon.owner, 'POST', '/v1/groups/current/leave')).statusCode).toBe(204);
    expect((await leagueSeen(h, lisbon.member)).code).toBe(code);
    expect((await call(h, lisbon.member, 'DELETE', `/v1/leagues/current/teams/${teamId}`)).statusCode).toBe(204);
    expect(await leagueOf(h, madrid.owner)).toBeNull();
  });
});

describe('DELETE /v1/leagues/current/teams/{teamId}', () => {
  it("takes a team out for good: its name leaves the others' timelines, and its code no longer works for it", async () => {
    const h = await start();
    const groups = await rivals(h);
    const code = await inOneLeague(h, groups);
    const { lisbon, madrid } = groups;
    const { teamId } = teamOf(await leagueSeen(h, lisbon.owner), 'Madrid Mornings');
    const cursor = (await timeline(h, lisbon.member)).after ?? '';
    expect((await call(h, lisbon.owner, 'DELETE', `/v1/leagues/current/teams/${teamId.toUpperCase()}`)).statusCode).toBe(204);
    expect(await leagueOf(h, madrid.member)).toBeNull();
    expect(await leagueLines(h, lisbon.member)).toEqual([{ league: 'Office Cup', team: 'Lisbon Lads' }]);
    expect((await timeline(h, lisbon.member, `?after=${encodeURIComponent(cursor)}`)).gone).toHaveLength(1);
    expect(await refused(joinLeague(h, madrid.owner, code))).toEqual([404, 'league_not_found']);
    expect((await db.query('SELECT count(*)::int AS n FROM league_counts')).rows).toEqual([{ n: 2 }]);
  });

  it('changes the code, so the old one opens the league for no other group, and the new one not for the team taken out', async () => {
    const h = await start();
    const groups = await rivals(h);
    const code = await inOneLeague(h, groups);
    const { lisbon, madrid } = groups;
    const { teamId } = teamOf(await leagueSeen(h, lisbon.owner), 'Madrid Mornings');
    expect((await call(h, lisbon.owner, 'DELETE', `/v1/leagues/current/teams/${teamId}`)).statusCode).toBe(204);
    const fresh = (await leagueSeen(h, lisbon.owner)).code;
    expect(fresh).toMatch(/^[A-Z2-9]{6}$/);
    expect(fresh).not.toBe(code);
    expect(await refused(joinLeague(h, madrid.owner, fresh ?? '', madrid.group))).toEqual([404, 'league_not_found']);
    const another = await startGroup(h, madrid.owner, { ...LISBON, name: 'Madrid Again' });
    expect(await refused(joinLeague(h, madrid.owner, code, another))).toEqual([404, 'league_not_found']);
    const third = await pairOf(h, ['Eve', 'Fay'], { ...LISBON, name: 'Third' });
    expect((await joinLeague(h, third.owner, fresh ?? '')).statusCode).toBe(200);
  });

  it('is for the owner of the group that runs it, and for another team of it', async () => {
    const h = await start();
    const groups = await rivals(h);
    await inOneLeague(h, groups);
    const { lisbon, madrid } = groups;
    const league = await leagueSeen(h, lisbon.owner);
    const [own, other] = [teamOf(league, 'Lisbon Lads').teamId, teamOf(league, 'Madrid Mornings').teamId];
    const remove = (who: Someone, id: string) => refused(call(h, who, 'DELETE', `/v1/leagues/current/teams/${id}`));
    expect(await remove(madrid.owner, own)).toEqual([403, 'owner_only']);
    expect(await remove(lisbon.owner, own)).toEqual([400, 'invalid_request']);
    expect(await remove(lisbon.owner, 'nope')).toEqual([400, 'invalid_request']);
    expect(await remove(lisbon.owner, madrid.group.id)).toEqual([404, 'team_not_found']);
    expect((await call(h, madrid.owner, 'POST', '/v1/leagues/current/leave')).statusCode).toBe(204);
    expect(await remove(madrid.owner, other)).toEqual([409, 'no_league']);
  });
});

describe('a league that has ended', () => {
  it('stands until the group begins or joins another, and the others keep its row', async () => {
    const h = await start();
    const groups = await rivals(h);
    await inOneLeague(h, groups);
    const { lisbon, madrid } = groups;
    setClock(h, '2027-02-02T12:00:00Z');
    expect((await leagueSeen(h, madrid.owner)).state).toBe('ended');
    expect(await refused(call(h, madrid.member, 'PUT', '/v1/me/league-count', { on: true }))).toEqual([409, 'no_league']);
    await leagueMade(h, madrid.owner, { ...LEAGUE, name: 'Second Cup' });
    expect((await leagueSeen(h, madrid.member)).name).toBe('Second Cup');
    expect((await call(h, madrid.member, 'GET', '/v1/me/sharing')).json<{ league: boolean }>().league).toBe(false);
    expect((await leagueSeen(h, lisbon.member)).teams.map((team) => team.name).sort()).toEqual(['Lisbon Lads', 'Madrid Mornings']);
    await countIn(h, madrid.member);
    await countIn(h, madrid.member, false); // off leaves every table, the old one's too
    const member = await memberIn(h, madrid.member, madrid.group);
    expect((await db.query('SELECT 1 FROM league_counts WHERE member_id = $1', [member])).rows).toEqual([]);
  });
});

describe('an owner who stops being one while a change is in flight', () => {
  it('is refused under the lock, and the change is not made', async () => {
    const held: { gone: Someone | null } = { gone: null };
    const h: Harness = await harness(db, {
      tuning: ROOMY,
      around: (deps) => ({
        ...deps,
        leagues: {
          ...deps.leagues,
          create: async (asker, body) => {
            if (held.gone !== null) expect((await call(h, held.gone, 'POST', '/v1/groups/current/leave')).statusCode).toBe(204);
            return deps.leagues.create(asker, body);
          },
        },
      }),
    });
    setClock(h, '2027-01-05T10:00:00Z');
    const { lisbon } = await rivals(h);
    held.gone = lisbon.owner;
    expect(await refused(call(h, lisbon.owner, 'POST', '/v1/leagues', LEAGUE))).toEqual([404, 'no_group']);
    expect((await db.query('SELECT 1 FROM leagues')).rows).toEqual([]);
  });
});

describe('a person in several groups', () => {
  it('names the group a league write is for, and reads each group’s own', async () => {
    const h = await start();
    const { lisbon, madrid } = await rivals(h);
    setClock(h, '2027-01-05T10:00:01Z');
    const other = await call(h, lisbon.owner, 'POST', '/v1/groups', { ...LISBON, name: 'Second' });
    const second = other.json<{ group: typeof lisbon.group }>().group;
    expect(await refused(call(h, lisbon.owner, 'POST', '/v1/leagues', LEAGUE))).toEqual([400, 'group_needed']);
    await leagueMade(h, lisbon.owner, LEAGUE, second);
    expect(await leagueOf(h, lisbon.owner)).toBeNull();
    expect((await leagueSeen(h, lisbon.owner, second)).name).toBe('Office Cup');
    expect(await refused(call(h, lisbon.owner, 'GET', inGroup('/v1/leagues/current', madrid.group)))).toEqual([404, 'no_group']);
  });
});
