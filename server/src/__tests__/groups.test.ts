// The group routes: starting a group (the owner, the season, the first invite), what each member
// sees, proposed targets that follow the members, the owner's changes, and every refusal.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { GroupView } from '../groups/view.js';
import { CODE_PATTERN } from '../invites/codes.js';
import { errorOf, harness, INVITE_BASE } from './support/harness.js';
import { consented, GROUP_BODY, inviteCodeIn, joined, signedUp, startGroup } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

/** A season of 31 days that starts on the day the group is made. */
const FROM_TODAY = { ...GROUP_BODY, season: { startsOn: '2026-12-13', endsOn: '2027-01-12' } };

describe('POST /v1/groups', () => {
  it('starts a group: the caller its owner, the season with proposed targets and a warm-up until it, an open invite', async () => {
    const h = await harness(db);
    const sam = await consented(h, 'Sam');
    const group = await startGroup(h, sam);
    expect(group).toEqual({
      id: group.id,
      name: 'Sunday League',
      timeZone: 'Europe/Lisbon',
      role: 'owner',
      banter: 'banter',
      season: {
        id: group.season.id,
        startsOn: '2026-12-13',
        endsOn: '2026-12-31',
        state: 'running',
        targets: { sessions: { value: 8, proposed: true }, dryDays: { value: 19, proposed: true } },
        forfeit: null,
        warmUp: true,
      },
      nextSeason: {
        id: group.nextSeason?.id,
        startsOn: '2027-01-01',
        endsOn: '2027-01-31',
        targets: { sessions: { value: 13, proposed: true }, dryDays: { value: 31, proposed: true } },
        forfeit: 'Last place buys dinner on 1 February.',
      },
      members: [{ memberId: group.members[0]?.memberId, displayName: 'Sam', role: 'owner', joinedAt: '2026-12-13T10:00:00.000Z', you: true }],
      invite: {
        code: group.invite?.code,
        link: `${INVITE_BASE}/j/${group.invite?.code}`,
        expiresAt: '2026-12-20T10:00:00.000Z',
      },
      nextOwner: null,
      goal: null,
    });
    expect(group.invite?.code).toMatch(CODE_PATTERN);
    expect(JSON.stringify(group)).not.toContain(sam.id);
    expect(h.logs.join('\n')).not.toContain('Sunday League');
  });

  it("keeps the owner's own targets and a null forfeit, and canonicalises the zone", async () => {
    const h = await harness(db);
    const sam = await consented(h, 'Sam');
    const group = await startGroup(h, sam, {
      ...FROM_TODAY,
      timeZone: 'europe/london',
      targets: { sessions: 40, dryDays: null },
      forfeit: '   ',
    });
    expect(group.timeZone).toBe('Europe/London');
    expect(group.season.targets).toEqual({ sessions: { value: 40, proposed: false }, dryDays: { value: 31, proposed: true } });
    expect(group.season.forfeit).toBeNull();
  });

  const BAD: ReadonlyArray<[string, object]> = [
    ['a name of 41', { ...GROUP_BODY, name: 'x'.repeat(41) }],
    ['a name with a line break', { ...GROUP_BODY, name: 'Sunday\nLeague' }],
    ['an unknown zone', { ...GROUP_BODY, timeZone: 'Mars/Olympus' }],
    ['an offset for a zone', { ...GROUP_BODY, timeZone: '+01:00' }],
    ['an end before the start', { ...GROUP_BODY, season: { startsOn: '2027-01-31', endsOn: '2027-01-01' } }],
    ['a one-day season', { ...GROUP_BODY, season: { startsOn: '2027-01-01', endsOn: '2027-01-01' } }],
    ['a season of 93 days', { ...GROUP_BODY, season: { startsOn: '2027-01-01', endsOn: '2027-04-03' } }],
    ['a date that is not one', { ...GROUP_BODY, season: { startsOn: '2027-02-30', endsOn: '2027-03-31' } }],
    ['a target of 0', { ...GROUP_BODY, targets: { sessions: 0, dryDays: null } }],
    ['a target of 1841', { ...GROUP_BODY, targets: { sessions: null, dryDays: 1841 } }],
    ['a fractional target', { ...GROUP_BODY, targets: { sessions: 2.5, dryDays: null } }],
    ['a forfeit of 121', { ...GROUP_BODY, forfeit: 'x'.repeat(121) }],
    ['a forfeit with a line break', { ...GROUP_BODY, forfeit: 'Dinner\nfor all' }],
    ['a missing season', { name: 'A', timeZone: 'UTC', targets: { sessions: null, dryDays: null }, forfeit: null }],
    ['a weight', { ...GROUP_BODY, weightKg: 80 }],
  ];

  it.each(BAD)('refuses %s with 400 invalid_request', async (_what, body) => {
    const h = await harness(db);
    const sam = await consented(h, 'Sam');
    const answer = await h.request({ method: 'POST', url: '/v1/groups', headers: sam.headers, payload: body });
    expect(answer.statusCode).toBe(400);
    expect(errorOf(answer).code).toBe('invalid_request');
  });

  it('accepts a season of exactly 92 days', async () => {
    const h = await harness(db);
    const sam = await consented(h, 'Sam');
    const group = await startGroup(h, sam, { ...GROUP_BODY, season: { startsOn: '2026-12-13', endsOn: '2027-03-14' } });
    expect(group.season.targets.dryDays.value).toBe(92);
  });

  it('refuses a person with no name 409 name_required', async () => {
    const h = await harness(db);
    const sam = await consented(h);
    const answer = await h.request({ method: 'POST', url: '/v1/groups', headers: sam.headers, payload: GROUP_BODY });
    expect(errorOf(answer).code).toBe('name_required');
  });

  it('starts a second group for a person in one; a sixth is 409 too_many_groups, even the fifth and sixth started at once', async () => {
    const h = await harness(db);
    const sam = await consented(h, 'Sam');
    const start = () => h.request({ method: 'POST', url: '/v1/groups', headers: sam.headers, payload: GROUP_BODY });
    for (let i = 0; i < 4; i += 1) expect((await start()).statusCode).toBe(201);
    const both = await Promise.all([start(), start()]);
    expect(both.map((answer) => answer.statusCode).sort()).toEqual([201, 409]);
    expect(errorOf(both.find((answer) => answer.statusCode === 409) ?? both[0]).code).toBe('too_many_groups');
    const counted = await db.query("SELECT count(*)::int AS n FROM members WHERE left_at IS NULL AND role = 'owner'");
    expect(counted.rows[0]).toEqual({ n: 5 });
    expect(errorOf(await start()).code).toBe('too_many_groups');
  });
});

describe('GET /v1/groups/current', () => {
  it('answers 404 no_group for a person in none', async () => {
    const h = await harness(db);
    const sam = await consented(h, 'Sam');
    const answer = await h.request({ method: 'GET', url: '/v1/groups/current', headers: sam.headers });
    expect(answer.statusCode).toBe(404);
    expect(errorOf(answer).code).toBe('no_group');
  });

  it('shows a member the group with its open invite, and targets that follow the members', async () => {
    const h = await harness(db);
    const sam = await consented(h, 'Sam');
    const code = inviteCodeIn(await startGroup(h, sam, FROM_TODAY));
    const people = await Promise.all(['Ana', 'Bea', 'Cat', 'Dan'].map((name) => consented(h, name)));
    for (const person of people) {
      h.clock.now = new Date(h.clock.now.getTime() + 1000);
      await joined(h, person, code);
    }
    const answer = await h.request({ method: 'GET', url: '/v1/groups/current', headers: people[0]!.headers });
    const group = answer.json<{ group: GroupView }>().group;
    expect(group.role).toBe('member');
    expect(group.invite?.code).toBe(code);
    expect(group.invite?.link).toBe(`${INVITE_BASE}/j/${code}`);
    expect(group.season.targets).toEqual({ sessions: { value: 65, proposed: true }, dryDays: { value: 155, proposed: true } });
    expect(group.members.map((member) => [member.displayName, member.role, member.you])).toEqual([
      ['Sam', 'owner', false],
      ['Ana', 'member', true],
      ['Bea', 'member', false],
      ['Cat', 'member', false],
      ['Dan', 'member', false],
    ]);
    expect(new Set(group.members.map((member) => member.memberId)).size).toBe(5);
  });
});

describe('PATCH /v1/groups/current', () => {
  it("changes any subset, and a null target goes back to the proposed one", async () => {
    const h = await harness(db);
    const sam = await consented(h, 'Sam');
    await startGroup(h, sam, FROM_TODAY);
    const patch = (payload: object) => h.request({ method: 'PATCH', url: '/v1/groups/current', headers: sam.headers, payload });
    const first = (await patch({ name: 'Monday Club', targets: { sessions: 50 } })).json<{ group: GroupView }>().group;
    expect(first.name).toBe('Monday Club');
    expect(first.season.targets.sessions).toEqual({ value: 50, proposed: false });
    expect(first.season.forfeit).toBe('Last place buys dinner on 1 February.');
    const second = (await patch({ targets: { sessions: null, dryDays: 20 }, forfeit: null })).json<{ group: GroupView }>().group;
    expect(second.season.targets).toEqual({ sessions: { value: 13, proposed: true }, dryDays: { value: 20, proposed: false } });
    expect(second.season.forfeit).toBeNull();
    expect(second.name).toBe('Monday Club');
    expect((await patch({})).statusCode).toBe(200);
  });

  it('changes the banter level, starting from banter, and refuses one that is not a level', async () => {
    const h = await harness(db);
    const sam = await consented(h, 'Sam');
    expect((await startGroup(h, sam)).banter).toBe('banter');
    const patch = (payload: object) => h.request({ method: 'PATCH', url: '/v1/groups/current', headers: sam.headers, payload });
    expect((await patch({ banter: 'merciless' })).json<{ group: GroupView }>().group.banter).toBe('merciless');
    expect((await patch({ name: 'Monday Club' })).json<{ group: GroupView }>().group.banter).toBe('merciless');
    expect(errorOf(await patch({ banter: 'brutal' })).code).toBe('invalid_request');
  });

  it('refuses a member 403 owner_only, a person in none 404 no_group, and a bad body 400', async () => {
    const h = await harness(db);
    const sam = await consented(h, 'Sam');
    const ana = await consented(h, 'Ana');
    const nobody = await consented(h, 'Nobody');
    await joined(h, ana, inviteCodeIn(await startGroup(h, sam)));
    const patch = (who: { headers: Record<string, string> }, payload: object) =>
      h.request({ method: 'PATCH', url: '/v1/groups/current', headers: who.headers, payload });
    expect(errorOf(await patch(ana, { name: 'Mine now' })).code).toBe('owner_only');
    expect(errorOf(await patch(nobody, { name: 'Mine' })).code).toBe('no_group');
    expect(errorOf(await patch(sam, { timeZone: 'UTC' })).code).toBe('invalid_request');
    expect(errorOf(await patch(sam, { targets: { sessions: -1 } })).code).toBe('invalid_request');
  });
});

describe('a person with no consent yet', () => {
  it('cannot reach the group routes', async () => {
    const h = await harness(db);
    const someone = await signedUp(h);
    const answer = await h.request({ method: 'POST', url: '/v1/groups', headers: someone.headers, payload: GROUP_BODY });
    expect(errorOf(answer).code).toBe('consent_required');
  });
});
