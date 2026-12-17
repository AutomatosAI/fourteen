// Push through the routes (docs/api.md, "Push"): the token routes, each kind's words and who gets it,
// and every gate: one's own act, the mute (every kind), a block, quiet hours on the group's clock,
// the 15-minute rule on `message` only, consent, friendsCheckIns and tellOnCheckIn, the day's cap of
// 12, the receipts job and the trained_today job. Expo is faked; nothing leaves the process.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { PUSHES_A_DAY } from '../push/send.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import { block, groupOf, memberIdOf, postMessage, pushedTo, putNotifications, putSharing, putToken, tokenFor } from './support/actions.js';
import { signedUp, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { checkIn, joinsNow, seasonGroup, setClock } from './support/season.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

type Three = Readonly<{ sam: Someone; bob: Someone; ana: Someone }>;

const SAM = tokenFor('sam');
const BOB = tokenFor('bob');
const ANA = tokenFor('ana');

/** Sam, Bob and Ana in Sunday League (Lisbon), each with a token, at 10:00 on 12 January 2027. */
async function three(h: Harness): Promise<Three> {
  setClock(h, '2027-01-12T10:00:00Z');
  const { sam } = await seasonGroup(h);
  const bob = await joinsNow(h, sam, 'Bob');
  const ana = await joinsNow(h, sam, 'Ana');
  for (const [who, token] of [[sam, SAM], [bob, BOB], [ana, ANA]] as const) expect((await putToken(h, who, token)).statusCode).toBe(204);
  // The week's challenge was set on Monday at 08:00 (challenges/week.ts), so the jobs here push
  // only what these tests are about.
  await h.deps.chat.challenges.set((await groupOf(h, sam)).id, '2027-01-11', 'long_one', h.clock.now);
  return { sam, bob, ana };
}

async function posted(h: Harness, who: Someone, payload: object): Promise<void> {
  expect((await postMessage(h, who, payload)).statusCode).toBeLessThan(300);
  await h.idle();
}

const later = (h: Harness, minutes: number): void => setClock(h, new Date(h.clock.now.getTime() + minutes * 60_000).toISOString());

describe('PUT and DELETE /v1/me/push-token', () => {
  it('takes only an Expo token, before consent, and moves a token to whoever registered it last', async () => {
    const h = await harness(db);
    const fresh = await signedUp(h);
    expect((await putToken(h, fresh, tokenFor('phone'))).statusCode).toBe(204);
    for (const payload of [
      { token: 'not-a-token', platform: 'ios' },
      { token: tokenFor('phone'), platform: 'web' },
      { token: tokenFor('a b'), platform: 'ios' },
      { token: tokenFor('phone'), platform: 'ios', weight: 80 },
    ]) {
      const answer = await h.request({ method: 'PUT', url: '/v1/me/push-token', headers: fresh.headers, payload });
      expect(errorOf(answer).code).toBe('invalid_request');
    }
    const other = await signedUp(h);
    expect((await putToken(h, other, tokenFor('phone'), 'android')).statusCode).toBe(204);
    const owners = await db.query('SELECT person_id, platform FROM push_tokens');
    expect(owners.rows).toEqual([{ person_id: other.id, platform: 'android' }]);
    const wrong = await h.request({ method: 'DELETE', url: '/v1/me/push-token', headers: fresh.headers, payload: { token: tokenFor('phone') } });
    expect(wrong.statusCode).toBe(204);
    expect((await db.query('SELECT 1 FROM push_tokens')).rows).toHaveLength(1);
    const right = await h.request({ method: 'DELETE', url: '/v1/me/push-token', headers: other.headers, payload: { token: tokenFor('phone') } });
    expect(right.statusCode).toBe(204);
    expect((await db.query('SELECT 1 FROM push_tokens')).rows).toHaveLength(0);
  });

  it('keeps at most five tokens a person: a sixth replaces the one registered longest ago', async () => {
    const h = await harness(db, { tuning: { writeBurst: 20 } });
    const sam = await signedUp(h);
    for (const name of ['p1', 'p2', 'p3', 'p4', 'p5', 'p6']) {
      later(h, 1);
      expect((await putToken(h, sam, tokenFor(name))).statusCode).toBe(204);
    }
    const kept = await db.query('SELECT token FROM push_tokens ORDER BY token');
    expect(kept.rows.map((row) => (row as { token: string }).token)).toEqual(['p2', 'p3', 'p4', 'p5', 'p6'].map(tokenFor));
  });
});

describe('what is pushed', () => {
  it("pushes a mention to the one mentioned and a message to the rest, never to the poster, with the group's name and the item", async () => {
    const h = await harness(db);
    const { sam, bob } = await three(h);
    const answer = await postMessage(h, sam, { text: 'Bob, Saturday?', mentions: [{ type: 'member', memberId: await memberIdOf(h, bob) }] });
    await h.idle();
    const { item } = answer.json<{ item: { id: string } }>();
    expect(pushedTo(h, BOB)).toEqual(['Sam mentioned you.']);
    expect(pushedTo(h, ANA)).toEqual(['Sam posted in the group.']);
    expect(pushedTo(h, SAM)).toEqual([]);
    const groupId = (await db.query('SELECT id FROM groups')).rows[0] as { id: string };
    const sent = [...h.expo.sent].sort((a, b) => a.to.localeCompare(b.to));
    expect(sent.map((message) => [message.to, message.title, message.data])).toEqual([
      [ANA, 'Sunday League', { kind: 'message', groupId: groupId.id, id: item.id }],
      [BOB, 'Sunday League', { kind: 'mention', groupId: groupId.id, id: item.id }],
    ]);
    expect(JSON.stringify(h.expo.sent)).not.toContain('Saturday');
  });

  it('holds `message` to one in any 15 minutes, and never a mention', async () => {
    const h = await harness(db);
    const { sam, bob, ana } = await three(h);
    await posted(h, sam, { text: 'One' });
    later(h, 5);
    await posted(h, bob, { text: 'Two', mentions: [{ type: 'member', memberId: await memberIdOf(h, ana) }] });
    later(h, 9);
    await posted(h, sam, { text: 'Three' });
    expect(pushedTo(h, ANA)).toEqual(['Sam posted in the group.', 'Bob mentioned you.']);
    expect(pushedTo(h, BOB)).toEqual(['Sam posted in the group.']);
    later(h, 1);
    await posted(h, sam, { text: 'Four' });
    expect(pushedTo(h, ANA)).toEqual(['Sam posted in the group.', 'Bob mentioned you.', 'Sam posted in the group.']);
  });

  it("pushes a coach's reply to all but the one who asked, a member who blocked the asker included", async () => {
    const h = await harness(db);
    const { sam, bob, ana } = await three(h);
    expect((await block(h, bob, await memberIdOf(h, ana))).statusCode).toBe(204);
    await posted(h, ana, { text: 'Auto?', mentions: [{ type: 'coach', coach: 'auto' }] });
    expect(pushedTo(h, ANA)).toEqual([]);
    expect(pushedTo(h, BOB)).toEqual(['Auto posted in the group.']);
    expect(pushedTo(h, SAM)).toEqual(['Ana posted in the group.']);
    expect(sam).toBeDefined();
  });

  it('pushes a check-in (first of the day), a pint told to the group, and the round-up', async () => {
    const h = await harness(db);
    const { sam, bob } = await three(h);
    await checkIn(h, bob, { startedAt: '2027-01-12T07:00:00Z', minutes: 42, type: 'run', source: 'manual' });
    await checkIn(h, bob, { startedAt: '2027-01-12T08:00:00Z', minutes: 50, type: 'swim', source: 'health' });
    await h.request({ method: 'POST', url: '/v1/pint', headers: sam.headers, payload: { tell: 'group' } });
    await h.request({ method: 'POST', url: '/v1/pint', headers: bob.headers, payload: { tell: 'auto' } });
    await h.idle();
    expect(pushedTo(h, ANA)).toEqual(['Bob checked in: a run, 42 min.', 'Sam is thinking about a pint. Talk them out of it.']);
    expect(pushedTo(h, BOB)).toEqual(['Sam is thinking about a pint. Talk them out of it.']);
    setClock(h, '2027-01-17T19:00:00Z');
    await h.roundUps();
    await h.idle();
    for (const token of [SAM, BOB, ANA]) expect(pushedTo(h, token).at(-1)).toBe("Auto has posted this week's round-up.");
  });
});

describe('the gates', () => {
  it('pushes nothing of any kind from a group the person muted', async () => {
    const h = await harness(db);
    const { sam, bob, ana } = await three(h);
    const muted = await putNotifications(h, ana, { friendsCheckIns: true, quietHours: null, muted: true });
    expect(muted.json()).toEqual({ friendsCheckIns: true, friendsTrainingNow: true, quietHours: null, muted: true });
    await posted(h, sam, { text: 'Hi', mentions: [{ type: 'member', memberId: await memberIdOf(h, ana) }] });
    await checkIn(h, bob, { startedAt: '2027-01-12T07:00:00Z', minutes: 42, type: 'run', source: 'manual' });
    await h.request({ method: 'POST', url: '/v1/pint', headers: sam.headers, payload: { tell: 'group' } });
    setClock(h, '2027-01-17T19:00:00Z');
    await h.roundUps();
    await h.idle();
    expect(pushedTo(h, ANA)).toEqual([]);
    expect(pushedTo(h, BOB).length).toBeGreaterThan(0);
  });

  it("pushes nothing about a blocked person to the one who blocked them, a blocked person's mention included", async () => {
    const h = await harness(db);
    const { sam, ana } = await three(h);
    expect((await block(h, ana, await memberIdOf(h, sam))).statusCode).toBe(204);
    await posted(h, sam, { text: 'Ana!', mentions: [{ type: 'member', memberId: await memberIdOf(h, ana) }] });
    await checkIn(h, sam, { startedAt: '2027-01-12T07:00:00Z', minutes: 42, type: 'run', source: 'manual' });
    await h.idle();
    expect(pushedTo(h, ANA)).toEqual([]);
    expect(pushedTo(h, BOB)).toEqual(['Sam posted in the group.', 'Sam checked in: a run, 42 min.']);
  });

  it("keeps quiet hours on the group's clock, a window across midnight included, and pushes nothing held back later", async () => {
    const h = await harness(db);
    const { sam, bob } = await three(h);
    expect((await putNotifications(h, bob, { friendsCheckIns: true, quietHours: null, muted: false })).statusCode).toBe(200);
    setClock(h, '2027-01-12T23:30:00Z');
    await posted(h, sam, { text: 'Late' });
    setClock(h, '2027-01-13T06:59:00Z');
    await posted(h, sam, { text: 'Early' });
    expect(pushedTo(h, ANA)).toEqual([]);
    expect(pushedTo(h, BOB)).toEqual(['Sam posted in the group.', 'Sam posted in the group.']);
    setClock(h, '2027-01-13T07:00:00Z');
    await h.jobs();
    expect(pushedTo(h, ANA)).toEqual([]);
  });

  it('pushes a check-in only to friendsCheckIns, and only while the one who checked in shares it and tells', async () => {
    const h = await harness(db);
    const { sam, bob, ana } = await three(h);
    await putNotifications(h, ana, { friendsCheckIns: false, quietHours: null, muted: false });
    await checkIn(h, sam, { startedAt: '2027-01-12T07:00:00Z', minutes: 42, type: 'run', source: 'manual' });
    await h.idle();
    expect([pushedTo(h, ANA), pushedTo(h, BOB)]).toEqual([[], ['Sam checked in: a run, 42 min.']]);
    await putSharing(h, bob, { checkIns: true, dryDays: true, tellOnCheckIn: false });
    await checkIn(h, bob, { startedAt: '2027-01-12T07:00:00Z', minutes: 42, type: 'run', source: 'manual' });
    await putSharing(h, ana, { checkIns: false, dryDays: true, tellOnCheckIn: true });
    await checkIn(h, ana, { startedAt: '2027-01-12T07:00:00Z', minutes: 42, type: 'run', source: 'manual' });
    await h.idle();
    expect(pushedTo(h, SAM)).toEqual([]);
  });

  it('pushes nothing to a person who has not agreed to the current wording', async () => {
    const h = await harness(db);
    const { sam, ana } = await three(h);
    const anaMember = await memberIdOf(h, ana);
    await db.query("UPDATE consents SET version = '2026-01' WHERE person_id = $1", [ana.id]);
    await posted(h, sam, { text: 'Hi', mentions: [{ type: 'member', memberId: anaMember }] });
    expect(pushedTo(h, ANA)).toEqual([]);
    expect(pushedTo(h, BOB)).toEqual(['Sam posted in the group.']);
  });
});

describe('the cap and Expo', () => {
  it(`sends at most ${PUSHES_A_DAY} pushes a person in the group's day; none held back counts, and the next day starts again`, async () => {
    const h = await harness(db, { tuning: { personBurst: 100 } });
    const { sam, ana } = await three(h);
    const anaMember = await memberIdOf(h, ana);
    await putNotifications(h, ana, { friendsCheckIns: true, quietHours: { from: '10:00', to: '10:30' }, muted: false });
    await posted(h, sam, { text: 'Held', mentions: [{ type: 'member', memberId: anaMember }] });
    later(h, 30);
    for (let sent = 0; sent < PUSHES_A_DAY + 3; sent += 1) {
      later(h, 1);
      await posted(h, sam, { text: `Ana ${sent}`, mentions: [{ type: 'member', memberId: anaMember }] });
    }
    expect(pushedTo(h, ANA)).toHaveLength(PUSHES_A_DAY);
    expect(pushedTo(h, BOB)).toHaveLength(2);
    setClock(h, '2027-01-13T10:31:00Z');
    await posted(h, sam, { text: 'Next day', mentions: [{ type: 'member', memberId: anaMember }] });
    expect(pushedTo(h, ANA)).toHaveLength(PUSHES_A_DAY + 1);
  });

  it('logs a failure to send by its kind and drops it; drops a token Expo calls gone, at send or in its receipt', async () => {
    const h = await harness(db);
    const { sam } = await three(h);
    h.expo.failing = true;
    expect((await postMessage(h, sam, { text: 'One' })).statusCode).toBe(201);
    await h.idle();
    expect(h.logs.some((line) => line.includes('"push.failed"') && line.includes('"network"'))).toBe(true);
    h.expo.failing = false;
    h.expo.goneAtSend.add(BOB);
    later(h, 16);
    await posted(h, sam, { text: 'Two' });
    const tokens = async (): Promise<string[]> =>
      (await db.query('SELECT token FROM push_tokens ORDER BY token')).rows.map((row) => (row as { token: string }).token);
    expect(await tokens()).toEqual([ANA, SAM]);
    const [ticket] = (await db.query('SELECT ticket_id FROM push_tickets')).rows as { ticket_id: string }[];
    h.expo.receiptsHeld.set(ticket?.ticket_id ?? '', 'gone');
    await h.jobs();
    expect(h.expo.asked).toEqual([]);
    later(h, 15);
    await h.jobs();
    expect(h.expo.asked).toEqual([[ticket?.ticket_id]]);
    expect(await tokens()).toEqual([SAM]);
    expect((await db.query('SELECT 1 FROM push_tickets')).rows).toEqual([]);
  });

  it('tells, once at 18:00 on a season day, each member who shares check-ins and has not trained, when one has', async () => {
    const h = await harness(db);
    const { sam, bob, ana } = await three(h);
    await putSharing(h, bob, { checkIns: false, dryDays: true, tellOnCheckIn: true });
    setClock(h, '2027-01-12T17:59:00Z');
    await h.jobs();
    expect(h.expo.sent).toEqual([]);
    await checkIn(h, sam, { startedAt: '2027-01-12T07:00:00Z', minutes: 42, type: 'run', source: 'manual' });
    await h.idle();
    const before = h.expo.sent.length;
    setClock(h, '2027-01-12T18:00:00Z');
    await h.jobs();
    later(h, 5);
    await h.jobs();
    expect(h.expo.sent.slice(before).map((message) => [message.to, message.body])).toEqual([
      [ANA, "1 of 2 have trained today. You're the one who hasn't."],
    ]);
    expect(ana).toBeDefined();
  });
});
