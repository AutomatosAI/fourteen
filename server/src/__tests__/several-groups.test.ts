// More than one group (PRD-003 US-301; docs/api.md, "More than one group"), on the real schema:
// which group a route means, GET /v1/me's groups and marks, the writes kept in every group on each
// group's own clock and season, two of them at once, and a push reaching a friend once.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { pushedTo, putNotifications, putToken, tokenFor } from './support/actions.js';
import { errorOf, harness } from './support/harness.js';
import { consented, GROUP_BODY, inviteCodeIn, joined, startGroup } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { setClock, setTargets } from './support/season.js';
import { call, inGroup, MADRID, memberIn, twoGroups } from './support/several.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const TUNING = { tuning: { writeBurst: 200, personBurst: 200 } };
type Group = Readonly<{ id: string; name: string; role: string }>;
type Me = Readonly<{ group: Group | null; groups: (Group & { mark: string })[] }>;

async function rows(sql: string, params: readonly unknown[] = []): Promise<readonly unknown[]> {
  return (await db.query(sql, [...params])).rows;
}

describe('which group a route means', () => {
  it('reads the group named, else the one joined first; refuses a bad id 400, a group not theirs 404, an unnamed write 400 group_needed', async () => {
    const h = await harness(db, TUNING);
    setClock(h, '2027-01-12T10:00:00Z');
    const { ana, sam, lisbon, madrid } = await twoGroups(h);
    const nameOf = async (url: string): Promise<string> => (await call(h, ana, 'GET', url)).json<{ group: Group }>().group.name;
    expect(await nameOf('/v1/groups/current')).toBe('Lisbon Lads');
    expect(await nameOf(inGroup('/v1/groups/current', madrid))).toBe('Madrid Mornings');
    expect(await nameOf(`/v1/groups/current?group=${madrid.id.toUpperCase()}`)).toBe('Madrid Mornings');
    expect(errorOf(await call(h, ana, 'GET', '/v1/groups/current?group=madrid')).code).toBe('invalid_request');
    const samsOnly = await consented(h, 'Bo');
    await startGroup(h, samsOnly, GROUP_BODY);
    const other = (await call(h, samsOnly, 'GET', '/v1/groups/current')).json<{ group: Group }>().group;
    expect(errorOf(await call(h, ana, 'GET', inGroup('/v1/groups/current', other))).code).toBe('no_group');
    const sharing = { checkIns: false, dryDays: true, tellOnCheckIn: true };
    expect(errorOf(await call(h, ana, 'PUT', '/v1/me/sharing', sharing)).code).toBe('group_needed');
    expect(errorOf(await call(h, ana, 'POST', '/v1/pint', { tell: 'auto' })).code).toBe('group_needed');
    expect((await call(h, ana, 'PUT', inGroup('/v1/me/sharing', madrid), sharing)).statusCode).toBe(200);
    expect((await call(h, ana, 'GET', inGroup('/v1/me/sharing', madrid))).json()).toEqual({ ...sharing, tellOnStart: false, steppedBack: false, weight: null, steps: false, distance: false, league: false, goal: false });
    expect((await call(h, ana, 'GET', '/v1/me/sharing')).json()).toMatchObject({ checkIns: true });
    expect((await call(h, sam, 'PUT', '/v1/me/sharing', sharing)).statusCode).toBe(200);
    expect((await call(h, ana, 'GET', inGroup('/v1/groups/current/chat', lisbon))).statusCode).toBe(200);
    expect((await call(h, ana, 'GET', inGroup('/v1/me/days?from=2027-01-01&to=2027-01-31', madrid))).statusCode).toBe(200);
  });

  it('lists the groups in GET /v1/me, joined first first, each with a mark that moves when its timeline does and no other', async () => {
    const h = await harness(db, TUNING);
    setClock(h, '2027-01-12T10:00:00Z');
    const { ana, cat, lisbon, madrid } = await twoGroups(h);
    const before = (await call(h, ana, 'GET', '/v1/me')).json<Me>();
    expect(before.group).toEqual({ id: lisbon.id, name: 'Lisbon Lads', role: 'member' });
    expect(before.groups.map(({ id, name, role }) => ({ id, name, role }))).toEqual([
      { id: lisbon.id, name: 'Lisbon Lads', role: 'member' },
      { id: madrid.id, name: 'Madrid Mornings', role: 'member' },
    ]);
    expect((await call(h, cat, 'POST', '/v1/groups/current/chat/messages', { text: 'Morning all' })).statusCode).toBe(201);
    const after = (await call(h, ana, 'GET', '/v1/me')).json<Me>();
    expect(after.groups[0]?.mark).toBe(before.groups[0]?.mark);
    expect(after.groups[1]?.mark).not.toBe(before.groups[1]?.mark);
  });

  it('moves a mark for a friend’s check-in, never for the person’s own, nor for a friend who keeps theirs private or has stepped back', async () => {
    const h = await harness(db, TUNING);
    setClock(h, '2027-01-12T10:00:00Z');
    const { ana, cat } = await twoGroups(h);
    const marks = async (): Promise<string[]> => (await call(h, ana, 'GET', '/v1/me')).json<Me>().groups.map((group) => group.mark);
    const run = { startedAt: '2027-01-12T07:00:00Z', minutes: 42, type: 'run', source: 'manual' };
    const [lisbonAtFirst, madridAtFirst] = await marks();
    expect((await call(h, ana, 'POST', '/v1/check-ins', run)).statusCode).toBe(201);
    expect(await marks()).toEqual([lisbonAtFirst, madridAtFirst]);
    for (const hidden of [{ checkIns: false }, { checkIns: true, steppedBack: true }]) {
      const sharing = { dryDays: true, tellOnCheckIn: true, steppedBack: false, ...hidden };
      expect((await call(h, cat, 'PUT', '/v1/me/sharing', sharing)).statusCode).toBe(200);
      const before = await marks();
      expect((await call(h, cat, 'POST', '/v1/check-ins', run)).statusCode).toBe(201);
      expect(await marks()).toEqual(before);
      expect((await call(h, cat, 'DELETE', '/v1/check-ins/2027-01-12')).statusCode).toBe(204);
    }
    const open = { checkIns: true, dryDays: true, tellOnCheckIn: true, steppedBack: false };
    expect((await call(h, cat, 'PUT', '/v1/me/sharing', open)).statusCode).toBe(200);
    const [lisbon, madrid] = await marks();
    expect((await call(h, cat, 'POST', '/v1/check-ins', run)).statusCode).toBe(201);
    const after = await marks();
    expect(after[0]).toBe(lisbon);
    expect(after[1]).not.toBe(madrid);
  });

  it('never moves a mark for a line a block hides: any line of someone the person blocked, a plan of someone who blocked them', async () => {
    const h = await harness(db, TUNING);
    setClock(h, '2027-01-12T10:00:00Z');
    const { ana, cat } = await twoGroups(h);
    const madrid = async (): Promise<string | undefined> => (await call(h, ana, 'GET', '/v1/me')).json<Me>().groups[1]?.mark;
    const run = { startedAt: '2027-01-12T07:00:00Z', minutes: 42, type: 'run', source: 'manual' };
    const plan = { part: 'evening', type: 'run' };
    await db.query('INSERT INTO blocks (blocker_id, blocked_id, blocked_at) VALUES ($1, $2, now())', [ana.id, cat.id]);
    const blocking = await madrid();
    expect((await call(h, cat, 'POST', '/v1/check-ins', run)).statusCode).toBe(201);
    expect((await call(h, cat, 'PUT', '/v1/plans/2027-01-13', plan)).statusCode).toBe(204);
    expect(await madrid()).toBe(blocking);
    await db.query('DELETE FROM blocks WHERE blocker_id = $1', [ana.id]);
    expect(await madrid()).not.toBe(blocking);

    expect((await call(h, cat, 'DELETE', '/v1/plans/2027-01-13')).statusCode).toBe(204);
    await db.query('INSERT INTO blocks (blocker_id, blocked_id, blocked_at) VALUES ($1, $2, now())', [cat.id, ana.id]);
    const blocked = await madrid();
    expect((await call(h, cat, 'PUT', '/v1/plans/2027-01-13', plan)).statusCode).toBe(204);
    expect(await madrid()).toBe(blocked);
  });

  it('lets a person join or start up to 5 groups: the fifth and sixth joined at once leave one 409 too_many_groups', async () => {
    const h = await harness(db, TUNING);
    setClock(h, '2027-01-12T10:00:00Z');
    const ana = await consented(h, 'Ana');
    const codes: string[] = [];
    for (let i = 0; i < 6; i += 1) codes.push(inviteCodeIn(await startGroup(h, await consented(h, `Owner ${i}`), GROUP_BODY)));
    for (const code of codes.slice(0, 4)) await joined(h, ana, code);
    const both = await Promise.all(codes.slice(4).map((code) => call(h, ana, 'POST', `/v1/invites/${code}/join`)));
    expect(both.map((answer) => answer.statusCode).sort()).toEqual([200, 409]);
    const refused = both.find((answer) => answer.statusCode === 409);
    expect(refused === undefined ? null : errorOf(refused).code).toBe('too_many_groups');
    expect(await rows('SELECT count(*)::int AS n FROM members WHERE person_id = $1 AND left_at IS NULL', [ana.id])).toEqual([{ n: 5 }]);
    expect(errorOf(await call(h, ana, 'POST', '/v1/groups', GROUP_BODY)).code).toBe('too_many_groups');
  });

  it('copies the targets into a group joined later, from its Monday on its clock, and nothing else', async () => {
    const h = await harness(db, TUNING);
    setClock(h, '2027-01-12T10:00:00Z');
    const sam = await consented(h, 'Sam');
    const lisbon = await startGroup(h, sam, GROUP_BODY);
    expect((await setTargets(h, sam, { sessionsAWeek: 4, dry: true })).statusCode).toBe(200);
    expect((await call(h, sam, 'POST', '/v1/check-ins', { startedAt: '2027-01-12T07:00:00Z', minutes: 30, type: 'run', source: 'manual' })).statusCode).toBe(201);
    const cat = await consented(h, 'Cat');
    const madrid = await startGroup(h, cat, MADRID);
    await joined(h, sam, inviteCodeIn(madrid));
    const inMadrid = await memberIn(h, sam, madrid);
    expect(await rows('SELECT from_monday::text AS m, sessions_a_week AS s, dry FROM member_targets WHERE member_id = $1', [inMadrid])).toEqual([
      { m: '2027-01-11', s: 4, dry: true },
    ]);
    expect(await rows('SELECT 1 FROM check_ins WHERE member_id = $1', [inMadrid])).toEqual([]);
    expect((await call(h, sam, 'GET', '/v1/me')).json<{ targets: unknown }>().targets).toEqual({ sessionsAWeek: 4, dry: true });
    expect(lisbon.id).not.toBe(madrid.id);
  });
});

describe('a write kept in every group', () => {
  it('keeps a session at 23:30 in Lisbon on the 12th there and the 13th in Madrid, and takes it back in both', async () => {
    const h = await harness(db, TUNING);
    setClock(h, '2027-01-12T10:00:00Z');
    const { ana, sam, cat, lisbon, madrid } = await twoGroups(h);
    setClock(h, '2027-01-12T23:30:00Z');
    const session = { startedAt: '2027-01-12T23:02:00Z', minutes: 20, type: 'run', source: 'manual' };
    const answer = await call(h, ana, 'POST', '/v1/check-ins', session);
    expect(answer.statusCode).toBe(201);
    expect(answer.json<{ checkIn: { date: string } }>().checkIn.date).toBe('2027-01-12');
    const named = await call(h, ana, 'POST', inGroup('/v1/check-ins', madrid), session);
    expect([named.statusCode, named.json<{ checkIn: { date: string } }>().checkIn.date]).toEqual([200, '2027-01-13']);
    const days = 'SELECT m.group_id, c.day::text AS day FROM check_ins c JOIN members m ON m.id = c.member_id ORDER BY day';
    expect(await rows(days)).toEqual([
      { group_id: lisbon.id, day: '2027-01-12' },
      { group_id: madrid.id, day: '2027-01-13' },
    ]);
    const todayIn = async (group: Readonly<{ id: string }>) =>
      (await call(h, ana, 'GET', inGroup('/v1/today', group))).json<{ date: string; checkInDays: string[] }>();
    expect((await todayIn(madrid)).date).toBe('2027-01-13');
    expect((await todayIn(madrid)).checkInDays).toEqual(['2027-01-12', '2027-01-13']);
    const lines = "SELECT group_id FROM chat_events WHERE type = 'check_in' AND removed_at IS NULL ORDER BY group_id";
    expect((await rows(lines)).length).toBe(2);
    expect((await call(h, ana, 'DELETE', '/v1/check-ins/2027-01-12')).statusCode).toBe(204);
    expect(await rows(days)).toEqual([]);
    expect(await rows(lines)).toEqual([]);
    expect([sam.id, cat.id]).toHaveLength(2);
  });

  it('keeps a dry answer where the day is open, refuses it only when no group takes it (the named group’s refusal)', async () => {
    const h = await harness(db, TUNING);
    setClock(h, '2027-01-12T10:00:00Z');
    const { ana, madrid } = await twoGroups(h);
    expect((await setTargets(h, ana, { sessionsAWeek: 3, dry: true })).statusCode).toBe(200);
    expect(await rows('SELECT count(*)::int AS n FROM member_targets')).toEqual([{ n: 2 }]);
    setClock(h, '2027-01-12T23:30:00Z');
    const answer = await call(h, ana, 'PUT', '/v1/dry-days/2027-01-13', { answer: 'dry' });
    expect(answer.statusCode).toBe(200);
    const kept = 'SELECT m.group_id, d.day::text AS day FROM dry_days d JOIN members m ON m.id = d.member_id';
    expect(await rows(kept)).toEqual([{ group_id: madrid.id, day: '2027-01-13' }]);
    expect(errorOf(await call(h, ana, 'PUT', '/v1/dry-days/2027-01-14', { answer: 'dry' })).code).toBe('day_closed');
  });

  it('passes over a group whose season has not begun, and answers with the first group that took it', async () => {
    const h = await harness(db, TUNING);
    setClock(h, '2027-01-12T10:00:00Z');
    const { ana, madrid } = await twoGroups(h, { ...MADRID, season: { startsOn: '2027-02-01', endsOn: '2027-02-28' } });
    // A gap the jobs have not filled yet (groups/warm-up.ts): for that minute the group has no season running.
    await db.query('DELETE FROM seasons WHERE warm_up');
    await setTargets(h, ana, { sessionsAWeek: 3, dry: true });
    type Today = { season: { state: string }; checkInDays: string[]; dry: { today: { date: string } | null } };
    const today = (await call(h, ana, 'GET', inGroup('/v1/today', madrid))).json<Today>();
    expect([today.season.state, today.checkInDays, today.dry.today?.date]).toEqual(['before', ['2027-01-12'], '2027-01-12']);
    const session = { startedAt: '2027-01-12T07:00:00Z', minutes: 30, type: 'run', source: 'manual' };
    const answer = await call(h, ana, 'POST', inGroup('/v1/check-ins', madrid), session);
    expect([answer.statusCode, answer.json<{ checkIn: { date: string } }>().checkIn.date]).toEqual([201, '2027-01-12']);
    expect(await rows('SELECT m.group_id FROM check_ins c JOIN members m ON m.id = c.member_id')).toHaveLength(1);
    const tomorrow = { answer: 'dry' };
    expect(errorOf(await call(h, ana, 'PUT', inGroup('/v1/dry-days/2027-01-13', madrid), tomorrow)).code).toBe('not_in_season');
    expect(errorOf(await call(h, ana, 'PUT', '/v1/dry-days/2027-01-13', tomorrow)).code).toBe('day_closed');
    expect((await call(h, ana, 'PUT', '/v1/plans/2027-01-13', { part: 'evening', type: 'run' })).statusCode).toBe(204);
    expect(await rows("SELECT count(*)::int AS n FROM chat_events WHERE type = 'plan' AND removed_at IS NULL")).toEqual([{ n: 2 }]);
    expect((await call(h, ana, 'DELETE', '/v1/plans/2027-01-13')).statusCode).toBe(204);
    expect(await rows("SELECT count(*)::int AS n FROM chat_events WHERE type = 'plan' AND removed_at IS NULL")).toEqual([{ n: 0 }]);
    expect(errorOf(await call(h, ana, 'PUT', '/v1/plans/2027-01-20', { part: 'evening' })).code).toBe('day_closed');
  });

  it('makes one check-in a group of two sent at once, and a dry answer at the same time lands in both', async () => {
    const h = await harness(db, TUNING);
    setClock(h, '2027-01-12T10:00:00Z');
    const { ana } = await twoGroups(h);
    await setTargets(h, ana, { sessionsAWeek: 3, dry: true });
    const session = { startedAt: '2027-01-12T07:00:00Z', minutes: 30, type: 'run', source: 'manual' };
    const answers = await Promise.all([
      call(h, ana, 'POST', '/v1/check-ins', session),
      call(h, ana, 'POST', '/v1/check-ins', { ...session, source: 'health' }),
      call(h, ana, 'PUT', '/v1/dry-days/2027-01-12', { answer: 'dry' }),
    ]);
    expect(answers.map((answer) => answer.statusCode).sort()).toEqual([200, 200, 201]);
    expect(await rows("SELECT source, count(*)::int AS n FROM check_ins GROUP BY source")).toEqual([{ source: 'health', n: 2 }]);
    expect(await rows("SELECT count(*)::int AS n FROM chat_events WHERE type = 'check_in' AND removed_at IS NULL")).toEqual([{ n: 2 }]);
    expect(await rows('SELECT count(*)::int AS n FROM dry_days')).toEqual([{ n: 2 }]);
  });
});

describe('a push about one act', () => {
  it('reaches a friend who shares two groups once, from a group they have not muted', async () => {
    const h = await harness(db, TUNING);
    setClock(h, '2027-01-12T10:00:00Z');
    const world = await twoGroups(h);
    const invite = (await call(h, world.cat, 'POST', '/v1/groups/current/invite')).json<{ code: string }>();
    await joined(h, world.sam, invite.code);
    for (const [who, name] of [[world.sam, 'sam'], [world.cat, 'cat']] as const) await putToken(h, who, tokenFor(name));
    const quiet = { friendsCheckIns: true, quietHours: null, muted: true };
    expect((await putNotifications(h, world.sam, quiet)).statusCode).toBe(400);
    expect((await call(h, world.sam, 'PUT', inGroup('/v1/me/notifications', world.lisbon), quiet)).statusCode).toBe(200);
    const session = { startedAt: '2027-01-12T07:00:00Z', minutes: 30, type: 'run', source: 'manual' };
    expect((await call(h, world.ana, 'POST', '/v1/check-ins', session)).statusCode).toBe(201);
    await h.idle();
    expect(pushedTo(h, tokenFor('sam'))).toHaveLength(1);
    expect(pushedTo(h, tokenFor('cat'))).toHaveLength(1);
    expect(h.expo.sent.find((message) => message.to === tokenFor('sam'))?.data).toMatchObject({ groupId: world.madrid.id });
  });

  it('takes the next shared group when the doer stepped back in the first, or the friend did', async () => {
    const h = await harness(db, TUNING);
    setClock(h, '2027-01-12T10:00:00Z');
    const world = await twoGroups(h);
    await joined(h, world.sam, (await call(h, world.cat, 'POST', '/v1/groups/current/invite')).json<{ code: string }>().code);
    await putToken(h, world.sam, tokenFor('sam'));
    await putToken(h, world.ana, tokenFor('ana'));
    const ALL_ON = { checkIns: true, dryDays: true, tellOnCheckIn: true };
    expect((await call(h, world.ana, 'PUT', inGroup('/v1/me/sharing', world.lisbon), { ...ALL_ON, steppedBack: true })).statusCode).toBe(200);
    expect((await call(h, world.ana, 'POST', '/v1/check-ins', { startedAt: '2027-01-12T07:00:00Z', minutes: 30, type: 'run', source: 'manual' })).statusCode).toBe(201);
    await h.idle();
    const samGot = h.expo.sent.filter((message) => message.to === tokenFor('sam'));
    expect(samGot.map((message) => message.data)).toEqual([expect.objectContaining({ kind: 'check_in', groupId: world.madrid.id })]);
    expect((await call(h, world.sam, 'PUT', inGroup('/v1/me/sharing', world.lisbon), { ...ALL_ON, steppedBack: true })).statusCode).toBe(200);
    expect((await call(h, world.ana, 'PUT', inGroup('/v1/me/sharing', world.lisbon), { ...ALL_ON, steppedBack: false })).statusCode).toBe(200);
    setClock(h, '2027-01-13T10:00:00Z');
    expect((await call(h, world.ana, 'POST', '/v1/check-ins', { startedAt: '2027-01-13T07:00:00Z', minutes: 30, type: 'run', source: 'manual' })).statusCode).toBe(201);
    await h.idle();
    const later = h.expo.sent.filter((message) => message.to === tokenFor('sam')).slice(1);
    expect(later.map((message) => message.data)).toEqual([expect.objectContaining({ kind: 'check_in', groupId: world.madrid.id })]);
  });
});
