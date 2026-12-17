// The league's calls (docs/api.md, Leagues) over a fake server: each address and body as the
// contract writes it, its own example parsed, a code that is null for anybody, and each refusal in
// its own words.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { ApiError } from '../../api/errors';
import { fakeServer, refused } from '../../onboarding/__tests__/fake-server';
import {
  countInLeague,
  joinLeague,
  leaveLeague,
  readLeague,
  startLeague,
  takeTeamOut,
} from '../api';
import { leagueMovedOn, leagueRefusal, leaguesMissing, takeOutRefusal } from '../refusals';
import { LeagueAnswerSchema } from '../schemas';
import { LEAGUE_REFUSALS } from '../strings';
import { leagueCodeWords, leagueNameWords } from '../typed';
import { LEAGUE } from './fixtures';

/** The example under `GET /v1/leagues/current`, as the contract prints it. */
function contractExample(): unknown {
  const api = readFileSync(path.resolve(__dirname, '../../../docs/api.md'), 'utf8');
  const after = api.slice(api.indexOf('### `GET /v1/leagues/current`'));
  return JSON.parse(/```json\n([\s\S]*?)```/.exec(after)?.[1] ?? '') as unknown;
}

describe('what the league’s calls send', () => {
  it('start: the name tidied, the weeks and when', async () => {
    const server = fakeServer({ 'POST /v1/leagues': { status: 201, body: { league: LEAGUE } } });
    const made = await startLeague(server.client, {
      name: '  Office Cup ',
      weeks: 6,
      starts: 'next_week',
    });
    expect(made).toEqual(LEAGUE);
    expect(server.bodies()).toEqual([{ name: 'Office Cup', weeks: 6, starts: 'next_week' }]);
  });

  it('join: the code alone; leave: nothing; take out: the team in the address', async () => {
    const server = fakeServer({
      'POST /v1/leagues/join': { status: 200, body: { league: LEAGUE } },
      'POST /v1/leagues/current/leave': { status: 204 },
      'DELETE /v1/leagues/current/teams/t-theirs': { status: 204 },
    });
    await joinLeague(server.client, 'K7M2QX');
    await leaveLeague(server.client);
    await takeTeamOut(server.client, 't-theirs');
    expect(server.calls()).toEqual([
      'POST /v1/leagues/join',
      'POST /v1/leagues/current/leave',
      'DELETE /v1/leagues/current/teams/t-theirs',
    ]);
    expect(server.bodies()).toEqual([{ code: 'K7M2QX' }, undefined, undefined]);
  });

  it('count me in: a yes or a no, and nothing else', async () => {
    const server = fakeServer({ 'PUT /v1/me/league-count': { status: 204 } });
    await countInLeague(server.client, true);
    await countInLeague(server.client, false);
    expect(server.bodies()).toEqual([{ on: true }, { on: false }]);
  });
});

describe('what the league’s answers hold', () => {
  const answer = (league: unknown) =>
    fakeServer({ 'GET /v1/leagues/current': { status: 200, body: { league } } }).client;

  it('the contract’s own example, whole', () => {
    const read = LeagueAnswerSchema.parse(contractExample()).league;
    expect(read?.teams.map((team) => team.name)).toEqual(['Lisbon Runners', 'The Other Floor']);
    expect(read?.teams[1]?.weeks[1]?.score).toBeNull();
    expect(read?.code).toBe('K7M2QX');
  });

  it('who runs it: only a plain yes, so a server that does not say offers nobody a take out', async () => {
    expect((await readLeague(answer(LEAGUE)))?.runs).toBe(true);
    expect((await readLeague(answer({ ...LEAGUE, runs: false })))?.runs).toBe(false);
    expect((await readLeague(answer({ ...LEAGUE, runs: undefined })))?.runs).toBe(false);
  });

  it('none, and a code that is null or no code at all', async () => {
    expect(await readLeague(answer(null))).toBeNull();
    expect((await readLeague(answer({ ...LEAGUE, code: null })))?.code).toBeNull();
    expect((await readLeague(answer({ ...LEAGUE, code: 'nonsense' })))?.code).toBeNull();
  });

  it('refuses a score off the scale', async () => {
    const teams = [{ ...LEAGUE.teams[0], weeks: [{ week: '2027-01-04', score: 15 }] }];
    const server = fakeServer({
      'GET /v1/leagues/current': { status: 200, body: { league: { ...LEAGUE, teams } } },
    });
    await expect(readLeague(server.client)).rejects.toBeDefined();
  });
});

describe('each refusal has its own words', () => {
  const words = async (status: number, code: string) => {
    const server = fakeServer({ 'POST /v1/leagues/join': refused(status, code) });
    return leagueRefusal(await joinLeague(server.client, 'K7M2QX').catch((error) => error));
  };

  it('for a join: in a league, no such code, full, started, too many tries', async () => {
    const said = [
      await words(409, 'in_league'),
      await words(404, 'league_not_found'),
      await words(409, 'league_full'),
      await words(409, 'league_started'),
      await words(429, 'limit_reached'),
    ];
    expect(said.slice(0, 4)).toEqual([
      LEAGUE_REFUSALS.inLeague,
      LEAGUE_REFUSALS.notFound,
      LEAGUE_REFUSALS.full,
      LEAGUE_REFUSALS.started,
    ]);
    expect(new Set(said).size).toBe(5);
  });

  it('taking a team out: owner_only is about who runs the league', () => {
    const error = new ApiError('forbidden', { status: 403, code: 'owner_only' });
    expect(takeOutRefusal(error)).toBe(LEAGUE_REFUSALS.notYours);
    expect(leagueRefusal(error)).toBe(LEAGUE_REFUSALS.ownerOnly);
  });

  it('reads the league again when it has moved on, and only then', () => {
    const conflict = (code: string) => new ApiError('conflict', { status: 409, code });
    expect(leagueMovedOn(conflict('in_league'))).toBe(true);
    expect(leagueMovedOn(conflict('league_full'))).toBe(false);
    expect(leagueMovedOn(new ApiError('network'))).toBe(false);
  });

  it('an older server’s 404 is no league to show; no_group and no signal are not that', () => {
    const missing = new ApiError('not_found', { status: 404, code: 'not_found' });
    expect(leaguesMissing(missing)).toBe(true);
    expect(leaguesMissing(new ApiError('not_found', { status: 404, code: 'no_group' }))).toBe(
      false,
    );
    expect(leaguesMissing(new ApiError('network'))).toBe(false);
    expect(leaguesMissing(null)).toBe(false);
  });
});

describe('what the owner types', () => {
  it('judges the name by a group name’s rule and the code by an invite code’s shape', () => {
    expect(leagueNameWords('Office Cup')).toBeUndefined();
    expect(leagueNameWords('  ')).toBeDefined();
    expect(leagueNameWords('x'.repeat(41))).toBeDefined();
    expect(leagueNameWords('two\nlines')).toBeDefined();
    expect(leagueCodeWords('k7m-2qx')).toBeUndefined();
    expect(leagueCodeWords('K7M')).toBeDefined();
    expect(leagueCodeWords('K7M2Q0')).toBeDefined();
  });
});
