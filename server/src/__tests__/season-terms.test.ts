// The next season's own targets and forfeit while a warm-up runs (PATCH /v1/groups/current with
// `seasonId`, the group's `nextSeason`, the invite preview), an add sent again after its answer was
// lost, a first day the group's clock has passed, and a second warm-up in the gap before the
// season to come (PRD-002 US-201; docs/api.md, "A season that starts any day").

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { GroupView } from '../groups/view.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import { consented, GROUP_BODY, startGroup, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { joinsNow, seasonGroup, setClock } from './support/season.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const NO_CHOICES = Object.freeze({ targets: { sessions: null, dryDays: null }, forfeit: null });
const WARM_UP = Object.freeze({ startsOn: '2026-12-13', endsOn: '2026-12-31' });

function addSeason(h: Harness, who: Someone, dates: object) {
  return h.request({ method: 'POST', url: '/v1/groups/current/seasons', headers: who.headers, payload: { ...dates, ...NO_CHOICES } });
}

function patch(h: Harness, who: Someone, payload: object) {
  return h.request({ method: 'PATCH', url: '/v1/groups/current', headers: who.headers, payload });
}

async function groupOf(h: Harness, who: Someone): Promise<GroupView> {
  const answer = await h.request({ method: 'GET', url: '/v1/groups/current', headers: who.headers });
  return answer.json<{ group: GroupView }>().group;
}

async function inviteCode(h: Harness, owner: Someone): Promise<string> {
  const answer = await h.request({ method: 'POST', url: '/v1/groups/current/invite', headers: owner.headers });
  return answer.json<{ code: string }>().code;
}

const count = async (sql: string) => (await db.query(sql)).rows.length;

describe("the next season's targets and forfeit", () => {
  it('are changed by the owner while a warm-up runs, and seen by members and on the invite', async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h);
    const ana = await joinsNow(h, sam, 'Ana');
    await addSeason(h, sam, WARM_UP);
    const january = (await groupOf(h, sam)).nextSeason?.id ?? '';
    const answer = await patch(h, sam, { seasonId: january, targets: { sessions: 40 }, forfeit: 'Loser cooks.' });
    expect(answer.statusCode).toBe(200);
    const group = answer.json<{ group: GroupView }>().group;
    expect(group.season).toMatchObject({ ...WARM_UP, forfeit: null });
    expect(group.season.targets.sessions.proposed).toBe(true);
    expect(group.nextSeason).toMatchObject({ id: january, forfeit: 'Loser cooks.' });
    expect(group.nextSeason?.targets).toEqual({ sessions: { value: 40, proposed: false }, dryDays: { value: 62, proposed: true } });
    expect((await groupOf(h, ana)).nextSeason).toMatchObject({ forfeit: 'Loser cooks.', targets: { sessions: { value: 40 } } });
    const bea = await consented(h, 'Bea');
    const preview = await h.request({ method: 'GET', url: `/v1/invites/${await inviteCode(h, sam)}`, headers: bea.headers });
    expect(preview.json()).toMatchObject({
      forfeit: null,
      nextSeason: { startsOn: '2027-01-01', endsOn: '2027-01-31', forfeit: 'Loser cooks.' },
    });
    const current = await patch(h, sam, { forfeit: 'Warm-up tea.' });
    expect(current.json<{ group: GroupView }>().group).toMatchObject({ season: { forfeit: 'Warm-up tea.' }, nextSeason: { forfeit: 'Loser cooks.' } });
  });

  it("refuses a member, another group's season, an id that is none, and a season that has ended", async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h, 'Europe/Lisbon', { startsOn: '2026-12-13', endsOn: '2026-12-26' });
    const ana = await joinsNow(h, sam, 'Ana');
    const first = (await groupOf(h, sam)).season.id;
    expect(errorOf(await patch(h, ana, { seasonId: first, forfeit: 'Tea.' })).code).toBe('owner_only');
    const bob = await consented(h, 'Bob');
    const theirs = (await startGroup(h, bob, { ...GROUP_BODY, name: 'Other' })).season.id;
    for (const seasonId of [theirs, 'january', '00000000-0000-4000-8000-000000000000']) {
      const refused = await patch(h, sam, { seasonId, name: 'Renamed', forfeit: 'Tea.' });
      expect([refused.statusCode, errorOf(refused).code]).toEqual([404, 'season_not_found']);
    }
    expect((await groupOf(h, sam)).name).toBe(GROUP_BODY.name);
    setClock(h, '2026-12-28T10:00:00Z');
    expect((await addSeason(h, sam, { startsOn: '2026-12-28', endsOn: '2027-01-24' })).statusCode).toBe(201);
    const ended = await patch(h, sam, { seasonId: first, forfeit: 'Tea.' });
    expect([ended.statusCode, errorOf(ended).code]).toEqual([409, 'season_ended']);
    expect((await patch(h, sam, { seasonId: (await groupOf(h, sam)).season.id, forfeit: 'Cake.' })).statusCode).toBe(200);
  });
});

describe('an add sent again', () => {
  it('is answered 200 with the group as it stands, with one season and one line', async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h);
    expect((await addSeason(h, sam, WARM_UP)).statusCode).toBe(201);
    const again = await addSeason(h, sam, WARM_UP);
    expect(again.statusCode).toBe(200);
    expect(again.json<{ group: GroupView }>().group.season).toMatchObject({ ...WARM_UP, state: 'running' });
    expect(await count('SELECT 1 FROM seasons')).toBe(2);
    expect(await count("SELECT 1 FROM chat_events WHERE type = 'season'")).toBe(1);
    expect(h.logs.filter((line) => line.includes('"event":"season.added"'))).toHaveLength(1);
    const other = await addSeason(h, sam, { startsOn: '2026-12-13', endsOn: '2026-12-30' });
    expect(errorOf(other).code).toBe('season_overlaps');
  });

  it('is never taken for the season the group started with', async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h, 'Europe/Lisbon', { startsOn: '2026-12-13', endsOn: '2027-01-09' });
    const same = await addSeason(h, sam, { startsOn: '2026-12-13', endsOn: '2027-01-09' });
    expect([same.statusCode, errorOf(same).code]).toEqual([409, 'season_overlaps']);
  });
});

describe('a first day the group has passed', () => {
  it('is refused 409 season_date_passed, on the group’s clock and not UTC', async () => {
    const h = await harness(db);
    setClock(h, '2026-12-13T20:00:00Z');
    const { sam } = await seasonGroup(h, 'Asia/Tokyo');
    const refused = await addSeason(h, sam, { startsOn: '2026-12-13', endsOn: '2026-12-31' });
    expect([refused.statusCode, errorOf(refused).code]).toEqual([409, 'season_date_passed']);
    expect((await addSeason(h, sam, { startsOn: '2026-12-14', endsOn: '2026-12-31' })).statusCode).toBe(201);
  });
});

describe('a second warm-up', () => {
  it('can start in the gap between an ended warm-up and the season to come', async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h);
    expect((await addSeason(h, sam, { startsOn: '2026-12-13', endsOn: '2026-12-20' })).statusCode).toBe(201);
    setClock(h, '2026-12-22T10:00:00Z');
    expect((await groupOf(h, sam)).season).toMatchObject({ startsOn: '2027-01-01', state: 'before' });
    const second = await addSeason(h, sam, { startsOn: '2026-12-22', endsOn: '2026-12-31' });
    expect(second.statusCode).toBe(201);
    expect(second.json<{ group: GroupView }>().group).toMatchObject({
      season: { startsOn: '2026-12-22', state: 'running' },
      nextSeason: { startsOn: '2027-01-01' },
    });
  });
});
