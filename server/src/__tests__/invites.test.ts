// Invites: making, replacing and cancelling one; what "Join" shows; one answer for every code that
// does not work; any case; joining, a full group and two joins racing for the last place; and no
// person's product id in another person's answer.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { GroupView } from '../groups/view.js';
import { CODE_PATTERN, INVITE_LIFETIME_MS } from '../invites/codes.js';
import { MESSAGES } from '../strings.js';
import { errorOf, harness, INVITE_BASE, type Harness } from './support/harness.js';
import { consented, GROUP_BODY, inviteCodeIn, joined, startGroup, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const preview = (h: Harness, who: Someone, code: string) =>
  h.request({ method: 'GET', url: `/v1/invites/${code}`, headers: who.headers });
const join = (h: Harness, who: Someone, code: string) =>
  h.request({ method: 'POST', url: `/v1/invites/${code}/join`, headers: who.headers });
const newInvite = (h: Harness, who: Someone) =>
  h.request({ method: 'POST', url: '/v1/groups/current/invite', headers: who.headers });

async function ownerWithGroup(h: Harness): Promise<Readonly<{ sam: Someone; code: string }>> {
  const sam = await consented(h, 'Sam');
  return { sam, code: inviteCodeIn(await startGroup(h, sam)) };
}

/** A code with the right shape that no invite has. */
function unusedCode(taken: readonly string[]): string {
  return ['ZZZZZZ', 'YYYYYY', 'XXXXXX'].find((code) => !taken.includes(code)) ?? 'WWWWWW';
}

describe('POST and DELETE /v1/groups/current/invite', () => {
  it('makes a new invite and stops the open one', async () => {
    const h = await harness(db);
    const { sam, code: first } = await ownerWithGroup(h);
    const made = await newInvite(h, sam);
    expect(made.statusCode).toBe(201);
    const invite = made.json<{ code: string; link: string; expiresAt: string }>();
    expect(invite.code).toMatch(CODE_PATTERN);
    expect(invite.code).not.toBe(first);
    expect(invite.link).toBe(`${INVITE_BASE}/j/${invite.code}`);
    expect(invite.expiresAt).toBe(new Date(h.clock.now.getTime() + INVITE_LIFETIME_MS).toISOString());
    const ana = await consented(h, 'Ana');
    expect(errorOf(await preview(h, ana, first)).code).toBe('invite_not_found');
    expect((await preview(h, ana, invite.code)).statusCode).toBe(200);
    expect(h.logs.join('\n')).not.toContain(invite.code);
  });

  it('cancels the open invite with 204, and the group shows none', async () => {
    const h = await harness(db);
    const { sam, code } = await ownerWithGroup(h);
    const cancelled = await h.request({ method: 'DELETE', url: '/v1/groups/current/invite', headers: sam.headers });
    expect(cancelled.statusCode).toBe(204);
    const group = (await h.request({ method: 'GET', url: '/v1/groups/current', headers: sam.headers })).json<{ group: GroupView }>().group;
    expect(group.invite).toBeNull();
    const ana = await consented(h, 'Ana');
    expect(errorOf(await join(h, ana, code)).code).toBe('invite_not_found');
  });

  it('refuses a member 403 owner_only and a person in none 404 no_group', async () => {
    const h = await harness(db);
    const { code } = await ownerWithGroup(h);
    const ana = await consented(h, 'Ana');
    const nobody = await consented(h, 'Nobody');
    await joined(h, ana, code);
    expect(errorOf(await newInvite(h, ana)).code).toBe('owner_only');
    expect(errorOf(await h.request({ method: 'DELETE', url: '/v1/groups/current/invite', headers: ana.headers })).code).toBe(
      'owner_only',
    );
    expect(errorOf(await newInvite(h, nobody)).code).toBe('no_group');
  });

  it('keeps one open invite a group when two are made at once', async () => {
    const h = await harness(db);
    const { sam } = await ownerWithGroup(h);
    const both = await Promise.all([newInvite(h, sam), newInvite(h, sam)]);
    expect(both.map((answer) => answer.statusCode)).toEqual([201, 201]);
    const open = await db.query('SELECT code FROM invites WHERE cancelled_at IS NULL');
    expect(open.rows).toHaveLength(1);
  });
});

describe('GET /v1/invites/{code}', () => {
  it('shows the group, its owner, its people and whether it is full, for a code in any case', async () => {
    const h = await harness(db);
    const { code } = await ownerWithGroup(h);
    const ana = await consented(h, 'Ana');
    for (const typed of [code, code.toLowerCase()]) {
      const answer = await preview(h, ana, typed);
      expect(answer.statusCode).toBe(200);
      expect(answer.json()).toEqual({
        groupName: 'Sunday League',
        ownerName: 'Sam',
        memberNames: ['Sam'],
        people: 1,
        forfeit: null,
        nextSeason: { ...GROUP_BODY.season, forfeit: GROUP_BODY.forfeit },
        full: false,
      });
    }
  });

  it("names the members in the group answer's order, owner first, and no memberId or product id", async () => {
    const h = await harness(db);
    const { sam, code } = await ownerWithGroup(h);
    const mates = await Promise.all(['Bob', 'Sean'].map((name) => consented(h, name)));
    for (const mate of mates) {
      h.clock.now = new Date(h.clock.now.getTime() + 1000);
      await joined(h, mate, code);
    }
    await h.request({ method: 'PATCH', url: '/v1/groups/current', headers: sam.headers, payload: { forfeit: '' } });
    const declan = await consented(h, 'Declan');
    const answer = await preview(h, declan, code);
    expect(answer.json()).toMatchObject({ memberNames: ['Sam', 'Bob', 'Sean'], people: 3, forfeit: null });
    const group = (await h.request({ method: 'GET', url: '/v1/groups/current', headers: sam.headers })).json<{ group: GroupView }>().group;
    expect(group.members.map((member) => member.displayName)).toEqual(['Sam', 'Bob', 'Sean']);
    for (const id of [sam.id, ...mates.map((mate) => mate.id), ...group.members.map((member) => member.memberId)]) {
      expect(answer.payload).not.toContain(id);
    }
  });

  it('answers every code that does not work the same 404 invite_not_found', async () => {
    const h = await harness(db);
    const { sam, code: replaced } = await ownerWithGroup(h);
    const cancelled = (await newInvite(h, sam)).json<{ code: string }>().code;
    await h.request({ method: 'DELETE', url: '/v1/groups/current/invite', headers: sam.headers });
    const expired = (await newInvite(h, sam)).json<{ code: string }>().code;
    h.clock.now = new Date(h.clock.now.getTime() + INVITE_LIFETIME_MS);
    const ana = await consented(h, 'Ana');
    const never = unusedCode([replaced, cancelled, expired]);
    const answers = [];
    for (const code of [replaced, cancelled, expired, never, 'short', 'K7M2Q0', '<b>12']) {
      answers.push(await preview(h, ana, encodeURIComponent(code)));
    }
    for (const answer of answers) {
      expect(answer.statusCode).toBe(404);
      expect(errorOf(answer)).toMatchObject({ code: 'invite_not_found', message: MESSAGES.inviteNotFound });
    }
    expect(new Set(answers.map((answer) => JSON.stringify({ ...errorOf(answer), requestId: '' }))).size).toBe(1);
  });
});

describe('the wrong-code limit', () => {
  it('holds back a person after too many wrong codes, a right code too, and not anyone else', async () => {
    const h = await harness(db, { tuning: { wrongCodesPerPerson: 3, wrongCodesPerAddress: 100, wrongCodeWindowMs: 60_000 } });
    const { code } = await ownerWithGroup(h);
    const ana = await consented(h, 'Ana');
    for (let i = 0; i < 3; i += 1) expect((await preview(h, ana, 'ZZZZZZ')).statusCode).toBe(404);
    const held = await preview(h, ana, code);
    expect(held.statusCode).toBe(429);
    expect(errorOf(held)).toMatchObject({ code: 'limit_reached', message: MESSAGES.tooManyWrongCodes });
    expect(held.headers['retry-after']).toBe('60');
    expect(errorOf(await join(h, ana, code)).code).toBe('limit_reached');
    const bea = await consented(h, 'Bea');
    expect((await preview(h, bea, code)).statusCode).toBe(200);
    h.clock.now = new Date(h.clock.now.getTime() + 60_000);
    expect((await preview(h, ana, code)).statusCode).toBe(200);
  });

  it('holds back an address after too many wrong codes from it, whoever sends them', async () => {
    const h = await harness(db, { tuning: { wrongCodesPerPerson: 100, wrongCodesPerAddress: 2, wrongCodeWindowMs: 60_000 } });
    const { code } = await ownerWithGroup(h);
    const [ana, bea, cat] = await Promise.all(['Ana', 'Bea', 'Cat'].map((name) => consented(h, name)));
    expect((await preview(h, ana!, 'ZZZZZZ')).statusCode).toBe(404);
    expect((await join(h, bea!, 'ZZZZZZ')).statusCode).toBe(404);
    expect((await preview(h, cat!, code)).statusCode).toBe(429);
    expect(h.logs.some((line) => line.includes('"call":"wrong-codes-address"'))).toBe(true);
  });

  it('counts a try when it arrives, so a burst sent at once is held back too', async () => {
    const h = await harness(db, { tuning: { wrongCodesPerPerson: 3, wrongCodesPerAddress: 100, wrongCodeWindowMs: 60_000 } });
    await ownerWithGroup(h);
    const ana = await consented(h, 'Ana');
    const burst = await Promise.all(Array.from({ length: 6 }, () => preview(h, ana, 'ZZZZZZ')));
    expect(burst.map((answer) => answer.statusCode).sort()).toEqual([404, 404, 404, 429, 429, 429]);
  });

  it('counts nothing for a good code', async () => {
    const h = await harness(db, { tuning: { wrongCodesPerPerson: 1, wrongCodeWindowMs: 60_000 } });
    const { code } = await ownerWithGroup(h);
    const ana = await consented(h, 'Ana');
    for (let i = 0; i < 3; i += 1) expect((await preview(h, ana, code)).statusCode).toBe(200);
  });
});

describe('POST /v1/invites/{code}/join', () => {
  it('joins the group and answers it as the new member sees it', async () => {
    const h = await harness(db);
    const { sam, code } = await ownerWithGroup(h);
    const ana = await consented(h, 'Ana');
    const group = await joined(h, ana, code.toLowerCase());
    expect(group.role).toBe('member');
    expect(group.members.map((member) => member.displayName)).toEqual(['Sam', 'Ana']);
    expect(h.logs.some((line) => line.includes('"event":"group.joined"'))).toBe(true);
    const me = (await h.request({ method: 'GET', url: '/v1/me', headers: ana.headers })).json<{ group: unknown }>();
    expect(me.group).toEqual({ id: group.id, name: 'Sunday League', role: 'member' });
    expect(JSON.stringify(group)).not.toContain(sam.id);
  });

  it('refuses 409 name_required, 409 already_in_group and 404 for a bad code', async () => {
    const h = await harness(db);
    const { sam, code } = await ownerWithGroup(h);
    const unnamed = await consented(h);
    expect(errorOf(await join(h, unnamed, code)).code).toBe('name_required');
    expect(errorOf(await join(h, sam, code)).code).toBe('already_in_group');
    const ana = await consented(h, 'Ana');
    expect(errorOf(await join(h, ana, 'ZZZZZZ')).code).toBe('invite_not_found');
    expect(errorOf(await join(h, ana, 'not-a-code')).code).toBe('invite_not_found');
  });

  it('answers name_required before the code is looked at; already_in_group only for a code of a group the person is in', async () => {
    const h = await harness(db);
    const { sam, code } = await ownerWithGroup(h);
    const unnamed = await consented(h);
    expect(errorOf(await join(h, unnamed, 'not-a-code')).code).toBe('name_required');
    expect(errorOf(await join(h, sam, 'ZZZZZZ')).code).toBe('invite_not_found');
    expect(errorOf(await join(h, sam, code)).code).toBe('already_in_group');
  });

  it('refuses a 21st person 409 group_full, and shows the group full', async () => {
    const h = await harness(db);
    const { code } = await ownerWithGroup(h);
    for (let i = 0; i < 19; i += 1) await joined(h, await consented(h, `Mate ${i}`), code);
    const late = await consented(h, 'Late');
    expect((await preview(h, late, code)).json()).toMatchObject({ people: 20, full: true });
    const answer = await join(h, late, code);
    expect(answer.statusCode).toBe(409);
    expect(errorOf(answer)).toMatchObject({ code: 'group_full', message: MESSAGES.groupFull });
  });

  it('lets one of two people racing for the last place in, and refuses the other', async () => {
    const h = await harness(db);
    const { code } = await ownerWithGroup(h);
    for (let i = 0; i < 18; i += 1) await joined(h, await consented(h, `Mate ${i}`), code);
    const [ana, bea] = await Promise.all([consented(h, 'Ana'), consented(h, 'Bea')]);
    const answers = await Promise.all([join(h, ana, code), join(h, bea, code)]);
    expect(answers.map((answer) => answer.statusCode).sort()).toEqual([200, 409]);
    expect(errorOf(answers.find((answer) => answer.statusCode === 409)!).code).toBe('group_full');
    const counted = await db.query('SELECT count(*)::int AS n FROM members WHERE left_at IS NULL');
    expect(counted.rows[0]?.n).toBe(20);
  });
});

describe("another person's product id", () => {
  it('is in none of the answers a member gets', async () => {
    const h = await harness(db);
    const { sam, code } = await ownerWithGroup(h);
    const ana = await consented(h, 'Ana');
    const bodies = [
      (await preview(h, ana, code)).payload,
      (await join(h, ana, code)).payload,
      (await h.request({ method: 'GET', url: '/v1/groups/current', headers: ana.headers })).payload,
      (await h.request({ method: 'GET', url: '/v1/me', headers: ana.headers })).payload,
      (await h.request({ method: 'GET', url: '/v1/groups/current', headers: sam.headers })).payload,
      (await h.request({ method: 'PATCH', url: '/v1/groups/current', headers: sam.headers, payload: { name: 'X' } })).payload,
    ];
    for (const body of bodies.slice(0, 4)) expect(body).not.toContain(sam.id);
    for (const body of bodies.slice(4)) expect(body).not.toContain(ana.id);
  });
});
