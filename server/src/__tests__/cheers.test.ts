// Cheers (docs/api.md, "Cheers"): one a member a line about a friend, taken back with another tap;
// the line's count, `you` and who, as each reader may see them; a changed line in the next poll;
// one's own line 400, a line that takes none or cannot be seen 404; blocks either way; the `cheer`
// push (at most one in any hour, behind mute, quiet hours and the day's cap).

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { block, memberIdOf, pushedTo, putNotifications, putSharing, putToken, timeline, tokenFor, type TimelineItem } from './support/actions.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import type { Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { checkIn, joinsNow, seasonGroup, setClock } from './support/season.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

type Three = Readonly<{ sam: Someone; bob: Someone; ana: Someone; lineId: string }>;

const BOB = tokenFor('bob');
const TUNING = { tuning: { writeBurst: 200 } };

/** Sam, Bob and Ana at 10:00 on 12 January 2027 (Lisbon); Bob has checked in and has a token. */
async function three(h: Harness): Promise<Three> {
  setClock(h, '2027-01-12T10:00:00Z');
  const { sam } = await seasonGroup(h);
  const bob = await joinsNow(h, sam, 'Bob');
  const ana = await joinsNow(h, sam, 'Ana');
  expect((await putToken(h, bob, BOB)).statusCode).toBe(204);
  expect((await checkIn(h, bob, { startedAt: '2027-01-12T07:00:00Z', minutes: 42, type: 'run', source: 'manual' })).statusCode).toBe(201);
  await h.idle();
  const line = (await timeline(h, sam)).items.find((item) => item.type === 'check_in');
  return { sam, bob, ana, lineId: line?.id ?? '' };
}

const cheer = (h: Harness, who: Someone, id: string, method: 'PUT' | 'DELETE' = 'PUT') =>
  h.request({ method, url: `/v1/groups/current/chat/events/${id}/cheer`, headers: who.headers });

async function cheersOn(h: Harness, who: Someone, id: string): Promise<unknown> {
  return (await timeline(h, who)).items.find((item: TimelineItem) => item.id === id)?.data?.cheers;
}

const later = (h: Harness, minutes: number): void => setClock(h, new Date(h.clock.now.getTime() + minutes * 60_000).toISOString());

describe('a cheer', () => {
  it('shows on the line with its count and who, `you` for the cheerer, and comes again in the next poll', async () => {
    const h = await harness(db, TUNING);
    const { sam, bob, ana, lineId } = await three(h);
    expect(await cheersOn(h, sam, lineId)).toEqual({ count: 0, you: false, by: [] });
    const page = await timeline(h, sam);
    expect((await cheer(h, ana, lineId)).statusCode).toBe(204);
    expect((await cheer(h, ana, lineId)).statusCode).toBe(204);
    const anaRef = { memberId: await memberIdOf(h, ana), displayName: 'Ana' };
    expect(await cheersOn(h, sam, lineId)).toEqual({ count: 1, you: false, by: [{ ...anaRef, you: false }] });
    expect(await cheersOn(h, ana, lineId)).toEqual({ count: 1, you: true, by: [{ ...anaRef, you: true }] });
    expect(await cheersOn(h, bob, lineId)).toMatchObject({ count: 1, you: false });
    const poll = await timeline(h, sam, `?after=${page.after ?? ''}`);
    expect(poll.items.find((item) => item.id === lineId)?.data?.cheers).toMatchObject({ count: 1 });
    expect((await cheer(h, ana, lineId, 'DELETE')).statusCode).toBe(204);
    expect(await cheersOn(h, sam, lineId)).toEqual({ count: 0, you: false, by: [] });
  });

  it('is 400 on one’s own line, and 404 on a line that takes none, is unknown or cannot be seen', async () => {
    const h = await harness(db, TUNING);
    const { sam, bob, ana, lineId } = await three(h);
    expect(errorOf(await cheer(h, bob, lineId)).code).toBe('invalid_request');
    const joined = (await timeline(h, sam)).items.find((item) => item.type === 'joined');
    expect(errorOf(await cheer(h, sam, joined?.id ?? '')).code).toBe('not_found');
    expect(errorOf(await cheer(h, sam, '00000000-0000-4000-8000-000000000000')).code).toBe('not_found');
    expect(errorOf(await cheer(h, sam, 'nope')).code).toBe('not_found');
    expect((await putSharing(h, bob, { checkIns: false, dryDays: true, tellOnCheckIn: true })).statusCode).toBe(200);
    expect(errorOf(await cheer(h, ana, lineId)).code).toBe('not_found');
  });

  it('is not made or shown between two people when one blocked the other', async () => {
    const h = await harness(db, TUNING);
    const { sam, bob, ana, lineId } = await three(h);
    expect((await cheer(h, ana, lineId)).statusCode).toBe(204);
    expect((await cheer(h, sam, lineId)).statusCode).toBe(204);
    expect((await block(h, sam, await memberIdOf(h, ana))).statusCode).toBe(204);
    expect(await cheersOn(h, sam, lineId)).toMatchObject({ count: 1, you: true });
    expect(await cheersOn(h, ana, lineId)).toMatchObject({ count: 1, you: true });
    expect(await cheersOn(h, bob, lineId)).toMatchObject({ count: 2 });
    expect((await block(h, bob, await memberIdOf(h, ana))).statusCode).toBe(204);
    expect(errorOf(await cheer(h, ana, lineId)).code).toBe('not_found');
  });
});

describe('the cheer push', () => {
  it('tells the one whose line it is, at most once in any hour, and once a cheerer and line ever', async () => {
    const h = await harness(db, TUNING);
    const { sam, ana, lineId } = await three(h);
    const lou = await joinsNow(h, sam, 'Lou');
    await cheer(h, ana, lineId);
    await h.idle();
    expect(pushedTo(h, BOB)).toEqual(['Ana cheered you on.']);
    later(h, 30);
    await cheer(h, sam, lineId);
    await h.idle();
    expect(pushedTo(h, BOB)).toHaveLength(1);
    later(h, 31);
    await cheer(h, sam, lineId, 'DELETE');
    await cheer(h, sam, lineId);
    await h.idle();
    expect(pushedTo(h, BOB)).toHaveLength(1);
    await cheer(h, lou, lineId);
    await h.idle();
    expect(pushedTo(h, BOB)).toEqual(['Ana cheered you on.', 'Lou cheered you on.']);
  });

  it('never pushes a cheer taken back and given again, however long after', async () => {
    const h = await harness(db, TUNING);
    const { ana, lineId } = await three(h);
    await cheer(h, ana, lineId);
    await h.idle();
    for (let round = 0; round < 3; round += 1) {
      later(h, 61);
      expect((await cheer(h, ana, lineId, 'DELETE')).statusCode).toBe(204);
      expect((await cheer(h, ana, lineId)).statusCode).toBe(204);
      await h.idle();
    }
    expect(pushedTo(h, BOB)).toEqual(['Ana cheered you on.']);
    expect(await cheersOn(h, ana, lineId)).toMatchObject({ count: 1, you: true });
  });

  it('is held back by mute and quiet hours; after a block there is no cheer to push', async () => {
    const h = await harness(db, TUNING);
    const { sam, bob, ana, lineId } = await three(h);
    await putNotifications(h, bob, { friendsCheckIns: true, quietHours: null, muted: true });
    await cheer(h, ana, lineId);
    await h.idle();
    await putNotifications(h, bob, { friendsCheckIns: true, quietHours: { from: '09:00', to: '11:00' }, muted: false });
    await cheer(h, sam, lineId);
    await h.idle();
    expect(pushedTo(h, BOB)).toEqual([]);
    await putNotifications(h, bob, { friendsCheckIns: true, quietHours: null, muted: false });
    await block(h, bob, await memberIdOf(h, sam));
    await cheer(h, sam, lineId, 'DELETE');
    expect(errorOf(await cheer(h, sam, lineId)).code).toBe('not_found');
    await h.idle();
    expect(pushedTo(h, BOB)).toEqual([]);
    expect(h.logs.join('\n')).not.toContain('cheered you');
  });
});
