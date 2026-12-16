// The owner's seasons through the routes (PRD-002 US-201; docs/api.md, "A season that starts any
// day"): the warm-up that runs until a season to come, the next season after one that runs, a
// season's dates changed before it starts, every refusal, the group's view of them, and the `season`
// line written once a season (at once for one that starts today, else by the job), never for a
// season the group was made in, nor for a warm-up.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { GroupView } from '../groups/view.js';
import type { BoardsView } from '../scoring/index.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import { consented, GROUP_BODY, joined, startGroup, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { answerDry, checkIn, getJson, joinsNow, seasonGroup, setClock, setTargets } from './support/season.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const NO_CHOICES = Object.freeze({ targets: { sessions: null, dryDays: null }, forfeit: null });
const WARM_UP = Object.freeze({ startsOn: '2026-12-13', endsOn: '2026-12-31' });
const JANUARY = Object.freeze({ startsOn: '2027-01-01', endsOn: '2027-01-31' });

function addSeason(h: Harness, who: Someone, dates: object, choices: object = NO_CHOICES) {
  return h.request({ method: 'POST', url: '/v1/groups/current/seasons', headers: who.headers, payload: { ...dates, ...choices } });
}

function moveSeason(h: Harness, who: Someone, id: string, dates: object) {
  return h.request({ method: 'PUT', url: `/v1/groups/current/seasons/${id}/dates`, headers: who.headers, payload: dates });
}

async function groupOf(h: Harness, who: Someone): Promise<GroupView> {
  const answer = await h.request({ method: 'GET', url: '/v1/groups/current', headers: who.headers });
  expect(answer.statusCode).toBe(200);
  return answer.json<{ group: GroupView }>().group;
}

async function seasonLines(): Promise<Array<{ day: string; data: unknown }>> {
  const result = await db.query("SELECT day::text AS day, data FROM chat_events WHERE type = 'season' ORDER BY seq");
  return result.rows as Array<{ day: string; data: unknown }>;
}

const logged = (h: Harness, event: string) => h.logs.filter((line) => line.includes(`"event":"${event}"`));

describe('a group whose season is still to come', () => {
  it('runs from the day it is made: a warm-up to the day before the season, which then takes over at nothing', async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h);
    const group = await groupOf(h, sam);
    expect(group.season).toMatchObject({ ...WARM_UP, state: 'running', forfeit: null, warmUp: true });
    expect(group.season.targets).toEqual({ sessions: { value: 8, proposed: true }, dryDays: { value: 19, proposed: true } });
    expect(group.nextSeason).toEqual({
      id: expect.any(String) as string,
      ...JANUARY,
      targets: { sessions: { value: 13, proposed: true }, dryDays: { value: 31, proposed: true } },
      forfeit: GROUP_BODY.forfeit,
    });
    expect((await setTargets(h, sam, { sessionsAWeek: 3, dry: true })).statusCode).toBe(200);
    expect((await answerDry(h, sam, '2026-12-13')).statusCode).toBe(200);
    const trained = await checkIn(h, sam, { startedAt: '2026-12-13T07:00:00Z', minutes: 30, type: 'run', source: 'manual' });
    expect(trained.statusCode).toBe(201);
    const boards = await getJson<BoardsView>(h, sam, '/v1/boards');
    expect(boards.week).toMatchObject({ number: 1, startsOn: '2026-12-13' });
    expect(boards.people[0]?.season).toMatchObject({ sessions: 1, dryDays: 1 });
    await h.jobs();
    expect(await seasonLines()).toEqual([]);
    setClock(h, '2027-01-01T00:30:00Z');
    await h.jobs();
    const january = await groupOf(h, sam);
    expect(january.season).toMatchObject({ ...JANUARY, id: group.nextSeason?.id, state: 'running', forfeit: GROUP_BODY.forfeit, warmUp: false });
    expect(january.nextSeason).toBeNull();
    expect(await seasonLines()).toEqual([{ day: '2027-01-01', data: JANUARY }]);
  });

  it('runs a warm-up of one day when the season starts tomorrow, and of 92 at most, with another after it', async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h, 'Europe/Lisbon', { startsOn: '2026-12-14', endsOn: '2027-01-10' });
    const oneDay = await groupOf(h, sam);
    expect(oneDay.season).toMatchObject({ startsOn: '2026-12-13', endsOn: '2026-12-13', state: 'running' });
    expect(oneDay.season.targets.sessions.value).toBe(1);
    const bea = await consented(h, 'Bea');
    await startGroup(h, bea, { ...GROUP_BODY, season: { startsOn: '2027-04-01', endsOn: '2027-04-28' } });
    expect((await groupOf(h, bea)).season).toMatchObject({ startsOn: '2026-12-13', endsOn: '2027-03-14', state: 'running' });
    setClock(h, '2027-03-15T09:00:00Z');
    expect((await groupOf(h, bea)).season.state).toBe('before');
    await Promise.all([h.jobs(), h.jobs()]);
    expect((await groupOf(h, bea)).season).toMatchObject({ startsOn: '2027-03-15', endsOn: '2027-03-31', state: 'running' });
    expect(logged(h, 'season.warm_up')).toHaveLength(1);
    expect((await db.query('SELECT 1 FROM seasons WHERE warm_up')).rows).toHaveLength(3);
  });

  it('answers an app that starts the same warm-up itself with the one that runs', async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h);
    const { id } = (await groupOf(h, sam)).season;
    const answer = await addSeason(h, sam, WARM_UP);
    expect(answer.statusCode).toBe(200);
    expect(answer.json<{ group: GroupView }>().group.season.id).toBe(id);
    expect((await db.query('SELECT 1 FROM seasons')).rows).toHaveLength(2);
  });

  it('runs one between a season that ended and the next the owner adds for later', async () => {
    const h = await harness(db);
    setClock(h, '2027-02-03T10:00:00Z');
    const { sam } = await seasonGroup(h);
    const answer = await addSeason(h, sam, { startsOn: '2027-02-08', endsOn: '2027-03-07' });
    expect(answer.statusCode).toBe(201);
    const { group } = answer.json<{ group: GroupView }>();
    expect(group.season).toMatchObject({ startsOn: '2027-02-03', endsOn: '2027-02-07', state: 'running', warmUp: true });
    expect(group.nextSeason).toMatchObject({ startsOn: '2027-02-08', endsOn: '2027-03-07' });
  });
});

describe('POST /v1/groups/current/seasons', () => {
  it('refuses a member, a first day before today, a season sharing a day, and the wrong shape', async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h);
    const ana = await joinsNow(h, sam, 'Ana');
    expect(errorOf(await addSeason(h, ana, WARM_UP))).toMatchObject({ code: 'owner_only' });
    expect((await addSeason(h, ana, WARM_UP)).statusCode).toBe(403);
    const yesterday = await addSeason(h, sam, { startsOn: '2026-12-12', endsOn: '2026-12-31' });
    expect([yesterday.statusCode, errorOf(yesterday).code]).toEqual([409, 'season_date_passed']);
    const overlapping = await addSeason(h, sam, { startsOn: '2026-12-13', endsOn: '2027-01-01' });
    expect([overlapping.statusCode, errorOf(overlapping).code]).toEqual([409, 'season_overlaps']);
    for (const payload of [
      { ...WARM_UP, ...NO_CHOICES, weightKg: 80 },
      { ...WARM_UP, targets: { sessions: null, dryDays: null } },
      { startsOn: '2026-12-13', endsOn: '2026-12-13', ...NO_CHOICES },
      { startsOn: '2026-12-13', endsOn: '2027-03-16', ...NO_CHOICES },
    ]) {
      const refused = await h.request({ method: 'POST', url: '/v1/groups/current/seasons', headers: sam.headers, payload });
      expect(errorOf(refused).code).toBe('invalid_request');
    }
    expect(await seasonLines()).toEqual([]);
  });

  it('refuses a second season to come, and one that would start after the one waiting', async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h);
    for (const dates of [{ startsOn: '2027-02-01', endsOn: '2027-02-28' }, { startsOn: '2026-12-14', endsOn: '2026-12-31' }]) {
      const refused = await addSeason(h, sam, dates);
      expect([refused.statusCode, errorOf(refused).code]).toEqual([409, 'season_waiting']);
    }
    const shorter = await addSeason(h, sam, { startsOn: '2026-12-13', endsOn: '2026-12-20' });
    expect([shorter.statusCode, errorOf(shorter).code]).toEqual([409, 'season_overlaps']);
    expect((await groupOf(h, sam)).season).toMatchObject(WARM_UP);
  });

  it('adds the next season while one runs, with its own targets and forfeit, and its line from the job', async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h, 'Europe/Lisbon', { startsOn: '2026-12-13', endsOn: '2027-01-09' });
    const next = { startsOn: '2027-01-10', endsOn: '2027-02-06' };
    const answer = await addSeason(h, sam, next, { targets: { sessions: 30, dryDays: null }, forfeit: 'Loser cooks.' });
    expect(answer.statusCode).toBe(201);
    const group = answer.json<{ group: GroupView }>().group;
    expect(group.season).toMatchObject({ startsOn: '2026-12-13', state: 'running', forfeit: GROUP_BODY.forfeit });
    expect(group.nextSeason).toMatchObject(next);
    expect(await seasonLines()).toEqual([]);
    const patched = await h.request({ method: 'PATCH', url: '/v1/groups/current', headers: sam.headers, payload: { forfeit: 'Cake.' } });
    expect(patched.json<{ group: GroupView }>().group.season.forfeit).toBe('Cake.');
    setClock(h, '2027-01-09T23:59:00Z');
    await h.jobs();
    expect(await seasonLines()).toEqual([]);
    setClock(h, '2027-01-10T00:00:00Z');
    await Promise.all([h.jobs(), h.jobs()]);
    await h.jobs();
    expect(await seasonLines()).toEqual([{ day: '2027-01-10', data: next }]);
    expect(logged(h, 'season.begun')).toHaveLength(1);
    const now = await groupOf(h, sam);
    expect(now.season).toMatchObject({ ...next, state: 'running', forfeit: 'Loser cooks.' });
    expect(now.season.targets.sessions).toEqual({ value: 30, proposed: false });
    expect(now.nextSeason).toBeNull();
  });

  it('adds the next season once the last one has ended', async () => {
    const h = await harness(db);
    setClock(h, '2027-02-03T10:00:00Z');
    const { sam } = await seasonGroup(h);
    expect((await groupOf(h, sam)).season.state).toBe('ended');
    const answer = await addSeason(h, sam, { startsOn: '2027-02-03', endsOn: '2027-03-02' });
    expect(answer.json<{ group: GroupView }>().group.season).toMatchObject({ startsOn: '2027-02-03', state: 'running' });
    expect(await seasonLines()).toEqual([{ day: '2027-02-03', data: { startsOn: '2027-02-03', endsOn: '2027-03-02' } }]);
  });

  it("is refused by the database when two adds race, whatever the code above it saw", async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h, 'Europe/Lisbon', { startsOn: '2026-11-01', endsOn: '2026-11-30' });
    const [one, two] = await Promise.all([addSeason(h, sam, WARM_UP), addSeason(h, sam, { startsOn: '2026-12-13', endsOn: '2026-12-20' })]);
    expect([one.statusCode, two.statusCode].sort()).toEqual([201, 409]);
    const seasons = await db.query('SELECT 1 FROM seasons');
    expect(seasons.rows).toHaveLength(2);
  });
});

describe('PUT /v1/groups/current/seasons/{id}/dates', () => {
  it('moves a season that has not started, and refuses one that has, one that is not there, and a member', async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h);
    const { season, nextSeason } = await groupOf(h, sam);
    const january = nextSeason?.id ?? '';
    const moved = await moveSeason(h, sam, january, { startsOn: '2027-01-04', endsOn: '2027-01-31' });
    expect(moved.statusCode).toBe(200);
    expect(moved.json<{ group: GroupView }>().group.nextSeason).toMatchObject({ id: january, startsOn: '2027-01-04' });
    expect(logged(h, 'season.moved')).toHaveLength(1);
    const started = await moveSeason(h, sam, season.id, { startsOn: '2026-12-14', endsOn: '2027-01-03' });
    expect([started.statusCode, errorOf(started).code]).toEqual([409, 'season_started']);
    const early = await moveSeason(h, sam, january, { startsOn: '2026-12-01', endsOn: '2026-12-12' });
    expect(errorOf(early).code).toBe('season_date_passed');
    for (const id of ['00000000-0000-4000-8000-000000000000', 'january']) {
      const missing = await moveSeason(h, sam, id, { startsOn: '2027-01-04', endsOn: '2027-01-31' });
      expect([missing.statusCode, errorOf(missing).code]).toEqual([404, 'season_not_found']);
    }
    const ana = await joinsNow(h, sam, 'Ana');
    expect(errorOf(await moveSeason(h, ana, january, { startsOn: '2027-01-05', endsOn: '2027-01-31' })).code).toBe('owner_only');
  });

  it('refuses dates that share a day with a season that runs', async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h, 'Europe/Lisbon', { startsOn: '2026-12-13', endsOn: '2026-12-31' });
    const added = await addSeason(h, sam, JANUARY);
    const id = added.json<{ group: GroupView }>().group.nextSeason?.id ?? '';
    const overlapping = await moveSeason(h, sam, id, { startsOn: '2026-12-31', endsOn: '2027-01-31' });
    expect([overlapping.statusCode, errorOf(overlapping).code]).toEqual([409, 'season_overlaps']);
  });

  it('keeps the warm-up running to the day before the season, wherever it moves, with what was done in it', async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h);
    const { season, nextSeason } = await groupOf(h, sam);
    setClock(h, '2026-12-15T10:00:00Z');
    const after = async (startsOn: string, endsOn: string) =>
      (await moveSeason(h, sam, nextSeason?.id ?? '', { startsOn, endsOn })).json<{ group: GroupView }>().group;
    const later = await after('2027-01-11', '2027-02-07');
    expect(later.season).toMatchObject({ id: season.id, startsOn: '2026-12-13', endsOn: '2027-01-10', state: 'running' });
    const sooner = await after('2026-12-21', '2027-01-17');
    expect(sooner.season).toMatchObject({ id: season.id, startsOn: '2026-12-13', endsOn: '2026-12-20', state: 'running' });
    const today = await after('2026-12-15', '2027-01-11');
    expect(today.season).toMatchObject({ id: nextSeason?.id, startsOn: '2026-12-15', state: 'running', warmUp: false });
    expect(today.nextSeason).toBeNull();
    await h.jobs();
    expect((await seasonLines()).map((line) => line.day)).toEqual(['2026-12-15']);
  });

  it("never moves another group's season", async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h);
    const theirs = (await groupOf(h, sam)).nextSeason?.id ?? '';
    const bea = await consented(h, 'Bea');
    await startGroup(h, bea, { ...GROUP_BODY, name: 'Other' });
    const answer = await moveSeason(h, bea, theirs, { startsOn: '2027-01-04', endsOn: '2027-01-31' });
    expect(errorOf(answer).code).toBe('season_not_found');
    expect((await groupOf(h, sam)).nextSeason?.startsOn).toBe('2027-01-01');
  });

  it('moved to the day the group was made, takes the place of the warm-up and gets no line', async () => {
    const h = await harness(db);
    const bob = await consented(h, 'Bob');
    const group = await startGroup(h, bob, { ...GROUP_BODY, name: 'Late' });
    const id = group.nextSeason?.id ?? '';
    const moved = await moveSeason(h, bob, id, { startsOn: '2026-12-13', endsOn: '2027-01-09' });
    expect(moved.json<{ group: GroupView }>().group.season).toMatchObject({ id, state: 'running' });
    await h.jobs();
    expect(await seasonLines()).toEqual([]);
    expect((await db.query('SELECT 1 FROM seasons')).rows).toHaveLength(1);
    expect(await joined(h, await consented(h, 'Ana'), group.invite?.code ?? '')).toMatchObject({ season: { id } });
  });
});
