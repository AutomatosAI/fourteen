// Groups in a league, for the league's tests: made, joined and counted in through the real routes.
// Sam and Bob are in Lisbon Lads, Cat and Dan in Madrid Mornings, an hour ahead, all in January 2027.

import { expect } from 'vitest';

import type { GroupView } from '../../groups/view.js';
import type { LeagueView } from '../../leagues/view.js';
import type { Harness } from './harness.js';
import { agreedToMore, consented, inviteCodeIn, joined, startGroup, type Someone } from './people.js';
import { answerDry, checkIn } from './season.js';
import { call, inGroup, LISBON, MADRID } from './several.js';

export type Pair = Readonly<{ owner: Someone; member: Someone; group: GroupView }>;
export type Rivals = Readonly<{ lisbon: Pair; madrid: Pair }>;

/** Every limit out of the way, for tests that make many calls. */
export const ROOMY = Object.freeze({ personBurst: 1000, writeBurst: 1000, addressPerWindow: 10_000 });

/** A group of two: its owner and one who joins at once, both agreed to the week ahead's wording. */
export async function pairOf(h: Harness, names: readonly [string, string], body: object): Promise<Pair> {
  const owner = await consented(h, names[0]);
  const group = await startGroup(h, owner, body);
  const member = await consented(h, names[1]);
  await joined(h, member, inviteCodeIn(group));
  for (const person of [owner, member]) await agreedToMore(h, person);
  return { owner, member, group };
}

export async function rivals(h: Harness): Promise<Rivals> {
  const lisbon = await pairOf(h, ['Sam', 'Bob'], LISBON);
  return { lisbon, madrid: await pairOf(h, ['Cat', 'Dan'], MADRID) };
}

export const LEAGUE = Object.freeze({ name: 'Office Cup', weeks: 4, starts: 'this_week' });

export async function leagueOf(h: Harness, who: Someone, group?: GroupView): Promise<LeagueView | null> {
  const url = '/v1/leagues/current';
  const answer = await call(h, who, 'GET', group === undefined ? url : inGroup(url, group));
  expect(answer.statusCode).toBe(200);
  return answer.json<{ league: LeagueView | null }>().league;
}

/** The league as someone sees it, which must be there. */
export async function leagueSeen(h: Harness, who: Someone, group?: GroupView): Promise<LeagueView> {
  const league = await leagueOf(h, who, group);
  if (league === null) throw new Error('The group is in no league.');
  return league;
}

/** The owner begins a league: its code. */
export async function leagueMade(h: Harness, owner: Someone, body: object = LEAGUE, group?: GroupView): Promise<string> {
  const answer = await call(h, owner, 'POST', group === undefined ? '/v1/leagues' : inGroup('/v1/leagues', group), body);
  expect(answer.statusCode).toBe(201);
  const { code } = answer.json<{ league: LeagueView }>().league;
  if (code === null) throw new Error('The league came with no code.');
  return code;
}

export const joinLeague = (h: Harness, owner: Someone, code: string, group?: GroupView) =>
  call(h, owner, 'POST', group === undefined ? '/v1/leagues/join' : inGroup('/v1/leagues/join', group), { code });

export async function countIn(h: Harness, who: Someone, on = true, group?: GroupView): Promise<void> {
  const url = '/v1/me/league-count';
  expect((await call(h, who, 'PUT', group === undefined ? url : inGroup(url, group), { on })).statusCode).toBe(204);
}

/** Both groups in one league, all four counted in. */
export async function inOneLeague(h: Harness, groups: Rivals): Promise<string> {
  const code = await leagueMade(h, groups.lisbon.owner);
  expect((await joinLeague(h, groups.madrid.owner, code)).statusCode).toBe(200);
  for (const who of everyone(groups)) await countIn(h, who);
  return code;
}

export const everyone = ({ lisbon, madrid }: Rivals): Someone[] => [lisbon.owner, lisbon.member, madrid.owner, madrid.member];

/** A dry day for each of them, on the clock's day, and a session that morning when asked. */
export async function dayOf(h: Harness, people: readonly Someone[], date: string, session = false): Promise<void> {
  for (const who of people) {
    expect((await answerDry(h, who, date)).statusCode).toBe(200);
    if (session) expect((await checkIn(h, who, { startedAt: `${date}T06:00:00Z`, minutes: 30, type: 'run', source: 'manual' })).statusCode).toBeLessThan(300);
  }
}

export const teamOf = (league: LeagueView, name: string): LeagueView['teams'][number] => {
  const team = league.teams.find((one) => one.name === name);
  if (team === undefined) throw new Error('No such team.');
  return team;
};
