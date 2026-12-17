// Leaving a group and the owner removing a member (docs/api.md, "Leaving a group"): the membership
// ends the same way for both (its days go, its lines are taken back, one `left` line, the room
// changed after the answer), the owner's place passes to the member who joined first, the group and
// its room go with the last member, and a removed person's codes for that group answer 404.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { BoardsView } from '../scoring/index.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import { groupOf, leave, memberIdOf, postMessage, putSharing, removeMember, timeline } from './support/actions.js';
import { consented, joined, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { checkIn, getJson, joinsNow, seasonGroup, setClock } from './support/season.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

type Three = Readonly<{ sam: Someone; bob: Someone; ana: Someone }>;

/** Sam (owner), then Bob, then Ana, a minute apart, each checked in; the room made by a post. */
async function three(h: Harness): Promise<Three> {
  setClock(h, '2027-01-12T09:00:00Z');
  const { sam } = await seasonGroup(h);
  setClock(h, '2027-01-12T09:01:00Z');
  const bob = await joinsNow(h, sam, 'Bob');
  setClock(h, '2027-01-12T09:02:00Z');
  const ana = await joinsNow(h, sam, 'Ana');
  setClock(h, '2027-01-12T10:00:00Z');
  for (const who of [sam, bob, ana]) await checkIn(h, who, { startedAt: '2027-01-12T07:00:00Z', minutes: 42, type: 'run', source: 'manual' });
  expect((await postMessage(h, ana, { text: 'Morning' })).statusCode).toBe(201);
  await h.idle();
  return { sam, bob, ana };
}

const roomMembers = (h: Harness): string[] => [...h.core.world.rooms.values()].flatMap((room) => room.members.map((member) => member.id));

describe('POST /v1/groups/current/leave', () => {
  it('ends the membership: its lines taken back, one left line, off the boards, out of the room, the words kept', async () => {
    const h = await harness(db);
    const { sam, ana } = await three(h);
    const anaMember = await memberIdOf(h, ana);
    const before = await timeline(h, sam);
    const anaLines = before.items.filter((item) => item.kind === 'event' && JSON.stringify(item.data).includes(anaMember)).map((item) => item.id);
    expect(anaLines).toHaveLength(2);
    expect((await leave(h, ana)).statusCode).toBe(204);
    await h.idle();
    expect(errorOf(await h.request({ method: 'GET', url: '/v1/groups/current', headers: ana.headers })).code).toBe('no_group');
    const poll = await timeline(h, sam, `?after=${before.after ?? ''}`);
    expect(poll.gone.sort()).toEqual([...anaLines].sort());
    expect(poll.items.map((item) => [item.type, (item.data as { member?: { displayName: string } }).member?.displayName])).toEqual([['left', 'Ana']]);
    expect((await timeline(h, sam)).items.some((item) => item.kind === 'message' && item.text === 'Morning')).toBe(true);
    expect(roomMembers(h)).not.toContain(ana.id);
    const boards = await getJson<BoardsView>(h, sam, '/v1/boards');
    expect(boards.people.map((person) => person.memberId)).not.toContain(anaMember);
    const kept = await db.query('SELECT (SELECT count(*) FROM check_ins c JOIN members m ON m.id = c.member_id WHERE m.person_id = $1)::int AS n', [ana.id]);
    expect(kept.rows).toEqual([{ n: 0 }]);
  });

  it("passes the owner's place to the member who joined first, and tells the owner who that is", async () => {
    const h = await harness(db);
    const { sam, bob, ana } = await three(h);
    const bobMember = await memberIdOf(h, bob);
    expect((await groupOf(h, sam)).nextOwner).toBe(bobMember);
    expect((await groupOf(h, bob)).nextOwner).toBeNull();
    expect((await leave(h, sam)).statusCode).toBe(204);
    const now = await groupOf(h, bob);
    expect(now.role).toBe('owner');
    expect(now.nextOwner).toBe(await memberIdOf(h, ana));
    expect((await groupOf(h, ana)).role).toBe('member');
  });

  it('takes the group and its room with the last member, and lets one who left come back as new', async () => {
    const h = await harness(db, { tuning: { personBurst: 100 } });
    const { sam, bob, ana } = await three(h);
    const invite = (await h.request({ method: 'POST', url: '/v1/groups/current/invite', headers: sam.headers })).json<{ code: string }>().code;
    expect((await leave(h, ana)).statusCode).toBe(204);
    await putSharing(h, bob, { checkIns: false, dryDays: false, tellOnCheckIn: false });
    await joined(h, ana, invite);
    expect((await h.request({ method: 'GET', url: '/v1/me/sharing', headers: ana.headers })).json()).toEqual({
      checkIns: true,
      dryDays: true,
      tellOnCheckIn: true,
      tellOnStart: false,
      steppedBack: false,
      weight: null,
      steps: false,
      distance: false,
      league: false,
      goal: false,
    });
    for (const who of [ana, bob]) expect((await leave(h, who)).statusCode).toBe(204);
    expect((await groupOf(h, sam)).nextOwner).toBeNull();
    expect(h.core.world.rooms.size).toBe(1);
    expect((await leave(h, sam)).statusCode).toBe(204);
    await h.idle();
    expect(h.core.world.rooms.size).toBe(0);
    expect((await db.query('SELECT 1 FROM groups')).rows).toEqual([]);
    expect(h.logs.some((line) => line.includes('"group.gone"'))).toBe(true);
    expect(errorOf(await leave(h, sam)).code).toBe('no_group');
  });
});

describe('DELETE /v1/groups/current/members/{memberId}', () => {
  it('lets only the owner remove a current member other than themselves', async () => {
    const h = await harness(db, { tuning: { personBurst: 100 } });
    const { sam, bob, ana } = await three(h);
    const anaMember = await memberIdOf(h, ana);
    expect(errorOf(await removeMember(h, bob, anaMember)).code).toBe('owner_only');
    expect(errorOf(await removeMember(h, sam, await memberIdOf(h, sam))).code).toBe('invalid_request');
    expect(errorOf(await removeMember(h, sam, '00000000-0000-4000-8000-000000000000')).code).toBe('member_not_found');
    expect(errorOf(await removeMember(h, sam, 'not-an-id')).code).toBe('member_not_found');
    expect((await removeMember(h, sam, anaMember)).statusCode).toBe(204);
    expect(errorOf(await removeMember(h, sam, anaMember)).code).toBe('member_not_found');
    const poll = await timeline(h, sam);
    expect(poll.items.filter((item) => item.type === 'left')).toHaveLength(1);
    expect(JSON.stringify(poll.items.find((item) => item.type === 'left'))).not.toContain('Sam');
  });

  it("answers a removed person's later codes for that group 404 invite_not_found, as a code that does not exist", async () => {
    const h = await harness(db, { tuning: { personBurst: 100 } });
    const { sam, ana } = await three(h);
    expect((await removeMember(h, sam, await memberIdOf(h, ana))).statusCode).toBe(204);
    const code = (await h.request({ method: 'POST', url: '/v1/groups/current/invite', headers: sam.headers })).json<{ code: string }>().code;
    const preview = await h.request({ method: 'GET', url: `/v1/invites/${code}`, headers: ana.headers });
    expect(errorOf(preview).code).toBe('invite_not_found');
    const join = await h.request({ method: 'POST', url: `/v1/invites/${code}/join`, headers: ana.headers });
    expect(errorOf(join).code).toBe('invite_not_found');
    const someoneElse = await consented(h, 'Cal');
    expect((await h.request({ method: 'GET', url: `/v1/invites/${code}`, headers: someoneElse.headers })).statusCode).toBe(200);
  });
});
