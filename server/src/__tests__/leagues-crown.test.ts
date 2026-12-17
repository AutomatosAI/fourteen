// The league crown (leagues/crowns.ts): given once a week is final on the last team's clock, one line in
// every team's timeline and one push to the members of the teams that took it, however often and on
// however many servers the job runs; and the league's fact in the Sunday round-up.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { giveCrown } from '../leagues/crowns.js';
import { pushedTo, putSharing, putToken, timeline, tokenFor } from './support/actions.js';
import { harness, type Harness } from './support/harness.js';
import { dayOf, everyone, inOneLeague, joinLeague, leagueSeen, pairOf, rivals, ROOMY, teamOf, type Rivals } from './support/leagues.js';
import { agreedToMore, consented, inviteCodeIn, joined, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { setClock } from './support/season.js';
import { call, LISBON } from './support/several.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());
beforeEach(() => db.reset());

const WEEK = '2027-01-04';
const FINAL = '2027-01-11T12:00:00Z';
const LISBON_WON = 'Lisbon Lads took the league crown this week.';
const MADRID_WON = 'Madrid Mornings took the league crown this week.';

async function start(): Promise<Harness> {
  const h = await harness(db, { tuning: ROOMY });
  setClock(h, '2027-01-05T10:00:00Z');
  return h;
}

/** Both groups in a league, each person with a token; Lisbon's two with a session more. */
async function playing(h: Harness): Promise<Rivals> {
  const groups = await rivals(h);
  await inOneLeague(h, groups);
  await withTokens(h, everyone(groups));
  await dayOf(h, everyone(groups), '2027-01-05');
  await dayOf(h, [groups.lisbon.owner, groups.lisbon.member], '2027-01-05', true);
  return groups;
}

/** A token of the person's own, in the characters Expo's have. */
const tokenOf = (who: Someone): string => tokenFor(who.id.replace(/[^A-Za-z0-9]/g, ''));

async function withTokens(h: Harness, people: readonly Someone[]): Promise<void> {
  for (const who of people) expect((await putToken(h, who, tokenOf(who))).statusCode).toBe(204);
}

async function jobsAt(h: Harness, iso: string): Promise<void> {
  setClock(h, iso);
  await h.jobs();
  await h.idle();
}

const crownsSeen = async (h: Harness, who: Someone) =>
  (await timeline(h, who)).items.filter((item) => item.type === 'league_crown').map((item) => item.data);
const pushed = (h: Harness, who: Someone): string[] => pushedTo(h, tokenOf(who)).filter((body) => body.includes('league crown'));

describe('the crown job', () => {
  it("waits for the last clock, then tells every team and pushes the winners' members, once", async () => {
    const h = await start();
    const groups = await playing(h);
    const { lisbon, madrid } = groups;
    await jobsAt(h, '2027-01-11T11:30:00Z'); // past noon in Madrid, not in Lisbon
    expect(await crownsSeen(h, madrid.member)).toEqual([]);
    for (let n = 0; n < 2; n += 1) await jobsAt(h, FINAL);
    for (const who of everyone(groups)) expect(await crownsSeen(h, who)).toEqual([{ week: WEEK, teams: ['Lisbon Lads'] }]);
    for (const who of [lisbon.owner, lisbon.member]) expect(pushed(h, who)).toEqual([LISBON_WON]);
    for (const who of [madrid.owner, madrid.member]) expect(pushed(h, who)).toEqual([]);
    const league = await leagueSeen(h, madrid.owner);
    expect(league.crowns).toEqual([{ week: WEEK, teams: [teamOf(league, 'Lisbon Lads').teamId] }]);
    expect(teamOf(league, 'Lisbon Lads').crowns).toBe(1);
    const push = h.expo.sent.find((message) => message.body === LISBON_WON);
    expect(push).toMatchObject({ title: 'Lisbon Lads', data: { kind: 'league_crown', groupId: lisbon.group.id } });
    expect(Object.keys(push?.data ?? {}).sort()).toEqual(['groupId', 'id', 'kind']);
  });

  it('is given by one of two servers that try at once', async () => {
    const h = await start();
    const { lisbon } = await playing(h);
    setClock(h, FINAL);
    const league = await leagueSeen(h, lisbon.owner);
    const ask = { leagueId: league.id, week: WEEK, teams: [teamOf(league, 'Lisbon Lads').teamId], at: h.clock.now };
    const given = await Promise.all([giveCrown(db, ask), giveCrown(db, ask)]);
    expect(given.filter((one) => one === null)).toHaveLength(1);
    expect(given.find((one) => one !== null)?.map(({ groupId }) => groupId)).toEqual([lisbon.group.id]);
  });

  it('is shared by a tie, and pushes someone in both teams once', async () => {
    const h = await start();
    const groups = await rivals(h);
    const { lisbon, madrid } = groups;
    const ana = await consented(h, 'Ana');
    await agreedToMore(h, ana);
    for (const { group } of [lisbon, madrid]) {
      setClock(h, new Date(h.clock.now.getTime() + 1000).toISOString());
      await joined(h, ana, inviteCodeIn(group));
    }
    await inOneLeague(h, groups);
    await withTokens(h, [...everyone(groups), ana]);
    await dayOf(h, everyone(groups), '2027-01-05');
    await jobsAt(h, FINAL);
    expect(await crownsSeen(h, lisbon.owner)).toEqual([{ week: WEEK, teams: ['Lisbon Lads', 'Madrid Mornings'] }]);
    expect(pushed(h, madrid.owner)).toEqual([MADRID_WON]);
    expect(pushed(h, ana)).toHaveLength(1);
  });

  it('does not reach a member of the winning team who stepped back', async () => {
    const h = await start();
    const { lisbon } = await playing(h);
    const third = await consented(h, 'Tom');
    await joined(h, third, inviteCodeIn(lisbon.group));
    await withTokens(h, [third]);
    await putSharing(h, third, { checkIns: true, dryDays: true, tellOnCheckIn: true, steppedBack: true });
    await jobsAt(h, FINAL);
    expect(pushed(h, lisbon.owner)).toEqual([LISBON_WON]);
    expect(pushed(h, third)).toEqual([]);
  });

  it('gives none in a week nobody scored, and does not work that week out again', async () => {
    const h = await start();
    const groups = await rivals(h);
    await inOneLeague(h, groups);
    await jobsAt(h, FINAL);
    expect(await crownsSeen(h, groups.lisbon.owner)).toEqual([]);
    expect((await db.query('SELECT week_monday::text AS week FROM league_crowns')).rows).toEqual([{ week: WEEK }]);
    expect(await h.deps.leagues.leaguesDue(h.clock.now)).toEqual([]);
  });

  it('writes a line for each week it missed and pushes only the latest', async () => {
    const h = await start();
    const { lisbon } = await playing(h);
    setClock(h, '2027-01-12T10:00:00Z');
    await dayOf(h, [lisbon.owner, lisbon.member], '2027-01-12', true);
    await jobsAt(h, '2027-01-18T12:00:00Z');
    expect((await crownsSeen(h, lisbon.owner)).map((data) => data?.week).sort()).toEqual([WEEK, '2027-01-11']);
    expect(pushed(h, lisbon.owner)).toHaveLength(1);
  });

  it('goes on when a group of the league has gone, and clears a league nobody plays', async () => {
    const h = await start();
    const { lisbon, madrid } = await playing(h);
    for (const who of [madrid.member, madrid.owner]) await call(h, who, 'POST', '/v1/groups/current/leave');
    await jobsAt(h, FINAL);
    expect(await crownsSeen(h, lisbon.owner)).toEqual([]); // nobody left to win it from
    for (const who of [lisbon.member, lisbon.owner]) await call(h, who, 'POST', '/v1/groups/current/leave');
    expect((await db.query('SELECT 1 FROM leagues')).rows).toHaveLength(1);
    await h.jobs();
    expect((await db.query('SELECT 1 FROM leagues')).rows).toEqual([]);
  });

  it("takes a removed team's name off the crowns it won", async () => {
    const h = await start();
    const groups = await rivals(h);
    const { lisbon, madrid } = groups;
    const third = await pairOf(h, ['Eve', 'Fay'], { ...LISBON, name: 'Third' });
    const code = await inOneLeague(h, groups);
    expect((await joinLeague(h, third.owner, code)).statusCode).toBe(200);
    await dayOf(h, everyone(groups), '2027-01-05');
    await jobsAt(h, FINAL);
    setClock(h, '2027-01-12T10:00:00Z');
    await dayOf(h, [madrid.owner, madrid.member], '2027-01-12');
    await jobsAt(h, '2027-01-18T12:00:00Z');
    expect(await crownsSeen(h, third.member)).toHaveLength(2);
    const { teamId } = teamOf(await leagueSeen(h, lisbon.owner), 'Madrid Mornings');
    expect((await call(h, lisbon.owner, 'DELETE', `/v1/leagues/current/teams/${teamId}`)).statusCode).toBe(204);
    expect(await crownsSeen(h, third.member)).toEqual([{ week: WEEK, teams: ['Lisbon Lads'] }]);
    expect(JSON.stringify(await timeline(h, third.member))).not.toContain('Madrid');
  });

  it('takes the name a crown was given under off it, when the group has been renamed since', async () => {
    const h = await start();
    const groups = await rivals(h);
    const { lisbon, madrid } = groups;
    await inOneLeague(h, groups);
    await dayOf(h, everyone(groups), '2027-01-05');
    await jobsAt(h, FINAL);
    expect((await crownsSeen(h, lisbon.member)).flatMap((crown) => crown?.teams)).toContain('Madrid Mornings');
    const renamed = await h.request({ method: 'PATCH', url: '/v1/groups/current', headers: madrid.owner.headers, payload: { name: 'Nice Now' } });
    expect(renamed.statusCode).toBe(200);
    const { teamId } = teamOf(await leagueSeen(h, lisbon.owner), 'Nice Now');
    expect((await call(h, lisbon.owner, 'DELETE', `/v1/leagues/current/teams/${teamId}`)).statusCode).toBe(204);
    expect(JSON.stringify(await timeline(h, lisbon.member))).not.toMatch(/Madrid|Nice Now/);
    expect((await crownsSeen(h, lisbon.member)).flatMap((crown) => crown?.teams)).toEqual(['Lisbon Lads']);
    expect(JSON.stringify((await db.query('SELECT winners FROM league_crowns')).rows)).not.toContain('Madrid');
  });
});

describe("the round-up's fact", () => {
  it('tells Auto where the group stands in its league, and nothing for a group in none', async () => {
    const h = await start();
    await playing(h);
    await pairOf(h, ['Eve', 'Fay'], { ...LISBON, name: 'Third' });
    setClock(h, '2027-01-10T19:00:00Z');
    await h.roundUps();
    await h.idle();
    const contexts = h.core.calls().flatMap(({ body }) => {
      const context = (body as Readonly<{ appContext?: unknown }> | undefined)?.appContext;
      return typeof context === 'string' ? [context.split('\n').at(-1) ?? ''] : [];
    });
    expect(contexts).toHaveLength(3);
    expect(contexts).toContain('The group leads the league.');
    expect(contexts).toContain('The group is behind the group "Lisbon Lads" in the league.');
    expect(contexts.filter((line) => line.includes('the league'))).toHaveLength(2);
  });
});
