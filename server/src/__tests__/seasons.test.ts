// The owner's seasons through the routes (PRD-002 US-201; docs/api.md, "A season that starts any
// day"): a warm-up before a season to come, the next season after one that runs, a season's dates
// changed before it starts, every refusal, the group's view of them, and the `season` line written
// once a season (at once for one that starts today, else by the job), never for the first.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { GroupView } from '../groups/view.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import { consented, GROUP_BODY, joined, startGroup, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { joinsNow, seasonGroup, setClock } from './support/season.js';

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

describe('a warm-up', () => {
  it('runs from today to the day before the season to come, which then takes over at nothing', async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h);
    const before = await groupOf(h, sam);
    expect(before.season).toMatchObject({ ...JANUARY, state: 'before', id: expect.any(String) as string });
    expect(before.nextSeason).toBeNull();
    const answer = await addSeason(h, sam, WARM_UP);
    expect(answer.statusCode).toBe(201);
    const group = answer.json<{ group: GroupView }>().group;
    expect(group.season).toMatchObject({ ...WARM_UP, state: 'running', forfeit: null });
    expect(group.season.targets).toEqual({ sessions: { value: 8, proposed: true }, dryDays: { value: 19, proposed: true } });
    expect(group.nextSeason).toEqual({
      id: before.season.id,
      ...JANUARY,
      targets: { sessions: { value: 13, proposed: true }, dryDays: { value: 31, proposed: true } },
      forfeit: GROUP_BODY.forfeit,
    });
    expect(await seasonLines()).toEqual([{ day: '2026-12-13', data: WARM_UP }]);
    expect(logged(h, 'season.added')).toHaveLength(1);
    expect(logged(h, 'season.begun')).toHaveLength(1);
    expect(h.logs.join('\n')).not.toContain('2026-12-31');
    setClock(h, '2027-01-01T00:30:00Z');
    await h.jobs();
    const january = await groupOf(h, sam);
    expect(january.season).toMatchObject({ ...JANUARY, id: before.season.id, state: 'running' });
    expect(january.season.forfeit).toBe(GROUP_BODY.forfeit);
    expect(january.nextSeason).toBeNull();
    expect((await seasonLines()).map((line) => line.day)).toEqual(['2026-12-13']);
  });

  it('works for a group started before this change, whose only season has not started', async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h);
    await db.query('UPDATE seasons SET added_at = NULL');
    setClock(h, '2026-12-20T09:00:00Z');
    const answer = await addSeason(h, sam, { startsOn: '2026-12-20', endsOn: '2026-12-31' });
    expect(answer.statusCode).toBe(201);
    expect(answer.json<{ group: GroupView }>().group.season).toMatchObject({ startsOn: '2026-12-20', state: 'running' });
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
    expect((await addSeason(h, sam, WARM_UP)).statusCode).toBe(201);
    const third = await addSeason(h, sam, { startsOn: '2027-02-01', endsOn: '2027-02-28' });
    expect(errorOf(third).code).toBe('season_waiting');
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
    const { sam } = await seasonGroup(h);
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
    const january = (await groupOf(h, sam)).season.id;
    const moved = await moveSeason(h, sam, january, { startsOn: '2027-01-04', endsOn: '2027-01-31' });
    expect(moved.statusCode).toBe(200);
    expect(moved.json<{ group: GroupView }>().group.season).toMatchObject({ id: january, startsOn: '2027-01-04', state: 'before' });
    expect(logged(h, 'season.moved')).toHaveLength(1);
    const warmUp = (await addSeason(h, sam, { startsOn: '2026-12-13', endsOn: '2027-01-03' })).json<{ group: GroupView }>().group.season.id;
    const started = await moveSeason(h, sam, warmUp, { startsOn: '2026-12-14', endsOn: '2027-01-03' });
    expect([started.statusCode, errorOf(started).code]).toEqual([409, 'season_started']);
    const overlapping = await moveSeason(h, sam, january, { startsOn: '2027-01-03', endsOn: '2027-01-31' });
    expect([overlapping.statusCode, errorOf(overlapping).code]).toEqual([409, 'season_overlaps']);
    const early = await moveSeason(h, sam, january, { startsOn: '2026-12-01', endsOn: '2026-12-12' });
    expect(errorOf(early).code).toBe('season_date_passed');
    for (const id of ['00000000-0000-4000-8000-000000000000', 'january']) {
      const missing = await moveSeason(h, sam, id, { startsOn: '2027-01-04', endsOn: '2027-01-31' });
      expect([missing.statusCode, errorOf(missing).code]).toEqual([404, 'season_not_found']);
    }
    const ana = await joinsNow(h, sam, 'Ana');
    expect(errorOf(await moveSeason(h, ana, january, { startsOn: '2027-01-05', endsOn: '2027-01-31' })).code).toBe('owner_only');
  });

  it("never moves another group's season", async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h);
    const theirs = (await groupOf(h, sam)).season.id;
    const bea = await consented(h, 'Bea');
    await startGroup(h, bea, { ...GROUP_BODY, name: 'Other' });
    const answer = await moveSeason(h, bea, theirs, { startsOn: '2027-01-04', endsOn: '2027-01-31' });
    expect(errorOf(answer).code).toBe('season_not_found');
    expect((await groupOf(h, sam)).season.startsOn).toBe('2027-01-01');
  });

  it('gives a season moved to start today its line at once', async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h);
    const warmUp = (await addSeason(h, sam, WARM_UP)).json<{ group: GroupView }>().group.season.id;
    setClock(h, '2026-12-14T10:00:00Z');
    expect(errorOf(await moveSeason(h, sam, warmUp, { startsOn: '2026-12-14', endsOn: '2026-12-31' })).code).toBe('season_started');
    const bob = await consented(h, 'Bob');
    const group = await startGroup(h, bob, { ...GROUP_BODY, name: 'Late' });
    const id = group.season.id;
    const moved = await moveSeason(h, bob, id, { startsOn: '2026-12-14', endsOn: '2027-01-10' });
    expect(moved.json<{ group: GroupView }>().group.season.state).toBe('running');
    expect((await seasonLines()).map((line) => line.day)).toEqual(['2026-12-13']);
    expect(await joined(h, await consented(h, 'Ana'), group.invite?.code ?? '')).toMatchObject({ season: { id } });
  });
});
