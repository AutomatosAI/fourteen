// The live chat's triggers (migrations/1797465600003_fourteen-live.sql), on PGlite's own LISTEN:
// a change to a group's timeline, made through the real routes, notifies `fourteen_chat` with the
// group's id and nothing else; the coaches' `answering` comes from the server, on its own channel,
// with the group, the coach's fixed name and on or off. Another group, and a private picture, tell
// nobody. That a separate pg connection receives them, and gets them back after it is lost, only a
// real Postgres shows (the image's boot check, and listener.test.ts on a fake client).

import { randomUUID } from 'node:crypto';

import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { ANSWERING_CHANNEL, CHANGED_CHANNEL } from '../live/channel.js';
import { groupOf, leave, putSharing, timeline } from './support/actions.js';
import { harness, type Harness } from './support/harness.js';
import type { Someone } from './support/people.js';
import { listenOn, type Heard } from './support/pglite-listener.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { checkIn, joinsNow, seasonGroup, setClock } from './support/season.js';

let db: TestDb;
let heard: Heard | null = null;

beforeAll(async () => {
  db = await testDb();
});
afterEach(async () => {
  await heard?.stop();
  heard = null;
});
afterAll(() => db.close());

type Two = Readonly<{ h: Harness; sam: Someone; bob: Someone; groupId: string; heard: Heard }>;

/** PGlite hands a notification on after the statement's answer: one turn of the loop later. */
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 5));

async function two(): Promise<Two> {
  const h = await harness(db, { tuning: { writeBurst: 200 } });
  setClock(h, '2027-01-12T10:00:00Z');
  const { sam } = await seasonGroup(h);
  const bob = await joinsNow(h, sam, 'Bob');
  const groupId = (await groupOf(h, sam)).id;
  await h.idle();
  await settle();
  heard = await listenOn(db);
  return { h, sam, bob, groupId, heard };
}

/** What came since the last look, emptied. */
async function since(listened: Heard): Promise<string[]> {
  await settle();
  return listened.raw.splice(0);
}

describe('the live triggers', () => {
  it('tell the group, by its id alone, of a check-in, a cheer, a post, a switch and a leave', async () => {
    const { h, sam, bob, groupId, heard: listened } = await two();
    const only = [`${CHANGED_CHANNEL} ${groupId}`];

    expect((await checkIn(h, bob, { startedAt: '2027-01-12T07:00:00Z', minutes: 42, type: 'run', source: 'manual' })).statusCode).toBe(201);
    expect(await since(listened)).toEqual(only);

    const line = (await timeline(h, sam)).items.find((item) => item.type === 'check_in');
    await since(listened);
    const cheer = await h.request({ method: 'PUT', url: `/v1/groups/current/chat/events/${line?.id ?? ''}/cheer`, headers: sam.headers });
    expect(cheer.statusCode).toBe(204);
    expect(await since(listened)).toEqual(only);

    expect((await h.request({ method: 'POST', url: '/v1/groups/current/chat/messages', headers: sam.headers, payload: { text: 'hi' } })).statusCode).toBe(201);
    await h.idle();
    expect(new Set(await since(listened))).toEqual(new Set(only));

    expect((await putSharing(h, bob, { checkIns: false, dryDays: true, tellOnCheckIn: true })).statusCode).toBe(200);
    expect(await since(listened)).toEqual(only);
    // Step back tells just as a switch does, going and coming back
    for (const steppedBack of [true, false]) {
      expect((await putSharing(h, bob, { checkIns: true, dryDays: true, tellOnCheckIn: true, steppedBack })).statusCode).toBe(200);
      expect(await since(listened)).toEqual(only);
    }

    expect((await leave(h, bob)).statusCode).toBe(204);
    await h.idle();
    expect(new Set(await since(listened))).toEqual(new Set(only));
  });

  it('say nothing when a member who keeps check-ins private, or has stepped back, trains or plans', async () => {
    const { h, bob, heard: listened } = await two();
    const run = { startedAt: '2027-01-12T07:00:00Z', minutes: 42, type: 'run', source: 'manual' } as const;
    for (const hidden of [{ checkIns: false }, { checkIns: true, steppedBack: true }]) {
      expect((await putSharing(h, bob, { dryDays: true, tellOnCheckIn: true, steppedBack: false, ...hidden })).statusCode).toBe(200);
      await since(listened);
      expect((await checkIn(h, bob, run)).statusCode).toBe(201);
      expect((await h.request({ method: 'PUT', url: '/v1/plans/2027-01-12', headers: bob.headers, payload: { part: 'evening', type: 'run' } })).statusCode).toBe(204);
      expect((await h.request({ method: 'DELETE', url: '/v1/check-ins/2027-01-12', headers: bob.headers })).statusCode).toBe(204);
      expect((await h.request({ method: 'DELETE', url: '/v1/plans/2027-01-12', headers: bob.headers })).statusCode).toBe(204);
      expect(await since(listened)).toEqual([]);
    }
  });

  it('tell the group when a delete all begins, and never another group', async () => {
    const { h, bob, groupId, heard: listened } = await two();
    const other = await harnessGroupOf(h);
    await since(listened);
    await db.query('UPDATE people SET erasing_at = $2 WHERE id = $1', [bob.id, h.clock.now]);
    expect(await since(listened)).toEqual([`${CHANGED_CHANNEL} ${groupId}`]);
    await db.query('UPDATE people SET erasing_at = $2 WHERE id = $1', [bob.id, new Date(h.clock.now.getTime() + 1000)]);
    expect(await since(listened)).toEqual([]);
    expect(other).not.toBe(groupId);
  });

  it('tell the group of a picture a line or a message shows, and nobody of a private one', async () => {
    const { h, sam, groupId, heard: listened } = await two();
    const memberId = (await groupOf(h, sam)).members.find((member) => member.you)?.memberId;
    const insert = `INSERT INTO photos (id, person_id, client_key, width, height, byte_count, created_at, use, attached_at, group_id, member_id)
                    VALUES ($1, $2, $3, 10, 10, 10, $4, $5, $4, $6, $7)`;
    await db.query(insert, [randomUUID(), sam.id, 'k-coach', h.clock.now, 'coach', null, null]);
    expect(await since(listened)).toEqual([]);
    const id = randomUUID();
    await db.query(insert, [id, sam.id, 'k-chat', h.clock.now, 'chat', groupId, memberId]);
    expect(await since(listened)).toEqual([`${CHANGED_CHANNEL} ${groupId}`]);
    await db.query('DELETE FROM photos WHERE id = $1', [id]);
    expect(await since(listened)).toEqual([`${CHANGED_CHANNEL} ${groupId}`]);
  });

  it('carry a coach answering on its own channel, from the server: the group, the coach, on or off', async () => {
    const { h, groupId, heard: listened } = await two();
    await h.deps.live?.store.answering(groupId, 'chef', true);
    await h.deps.live?.store.answering(groupId, 'chef', false);
    expect(await since(listened)).toEqual([`${ANSWERING_CHANNEL} ${groupId} chef on`, `${ANSWERING_CHANNEL} ${groupId} chef off`]);
    expect(listened.notices.at(-1)).toEqual({ kind: 'answering', groupId, coach: 'chef', on: false });
  });
});

/** A second group, Zed's, in the same database. */
async function harnessGroupOf(h: Harness): Promise<string> {
  const { sam: zed } = await seasonGroup(h);
  return (await groupOf(h, zed)).id;
}
