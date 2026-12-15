// GET /v1/groups/current/chat: the room's messages and the event lines merged in time order, pages
// back with `before`, polls with `after` that read Automatos only when the server wrote into the room
// (one read shared by the group), lines changed or gone, and Automatos down.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { json } from '../automatos/__tests__/support/fake-core.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import type { Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { CHECK_IN, checkIn, joinsNow, seasonGroup, setClock } from './support/season.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

type Item = { kind: 'message' | 'event'; id: string; type?: string; text?: string | null; data?: Record<string, unknown>; author?: unknown };
type Page = { items: Item[]; gone: string[]; before: string | null; after: string | null; more: boolean; messages: string };

async function read(h: Harness, who: Someone, query = ''): Promise<Page> {
  const answer = await h.request({ method: 'GET', url: `/v1/groups/current/chat${query}`, headers: who.headers });
  expect(answer.statusCode).toBe(200);
  return answer.json<Page>();
}

function post(h: Harness, who: Someone, text: string) {
  return h.request({ method: 'POST', url: '/v1/groups/current/chat/messages', headers: who.headers, payload: { text } });
}

const roomReads = (h: Harness) => h.core.calls().filter((call) => call.method === 'GET' && call.url.includes('/messages?'));

async function group(h: Harness): Promise<{ sam: Someone; bob: Someone }> {
  setClock(h, '2027-01-17T08:00:00Z');
  const { sam } = await seasonGroup(h);
  const bob = await joinsNow(h, sam, 'Bob');
  return { sam, bob };
}

describe('the newest page', () => {
  it("holds only event lines until the group has a room, and doesn't make one", async () => {
    const h = await harness(db);
    const { sam } = await group(h);
    setClock(h, '2027-01-17T08:01:00Z');
    await checkIn(h, sam);
    const page = await read(h, sam);
    expect(page.items.map((item) => [item.kind, item.type])).toEqual([
      ['event', 'joined'],
      ['event', 'check_in'],
    ]);
    expect(page.items[1]?.data).toEqual({
      member: { memberId: expect.any(String) as string, displayName: 'Sam', you: true },
      type: 'run',
      minutes: 42,
      source: 'manual',
      photo: null,
      cheers: { count: 0, you: false, by: [] },
    });
    expect(page.messages).toBe('ok');
    expect(page.before).toBeNull();
    expect(h.core.world.rooms.size).toBe(0);
  });

  it('merges messages and lines in time order, names authors by memberId, and never sends a person id', async () => {
    const h = await harness(db);
    const { sam, bob } = await group(h);
    await post(h, bob, 'Morning');
    setClock(h, '2027-01-17T10:00:00Z');
    await checkIn(h, sam);
    const page = await read(h, sam);
    expect(page.items.map((item) => item.kind)).toEqual(['event', 'message', 'event']);
    expect(page.items[1]).toMatchObject({ text: 'Morning', author: { type: 'member', displayName: 'Bob', you: false } });
    expect(JSON.stringify(page)).not.toContain(bob.id);
    expect(JSON.stringify(page)).not.toContain(sam.id);
  });

  it('shows an erased author as null, removed words as removed, and a failed coach note as failed', async () => {
    const h = await harness(db);
    const { sam } = await group(h);
    await post(h, sam, 'first');
    const room = [...h.core.world.rooms.values()][0];
    const base = { role: 'user', mentions: [], replyTo: null, createdAt: '2027-01-17T09:30:00' };
    room?.messages.push(
      { ...base, id: 'msg-erased', author: null, parts: [{ type: 'removed' }], source: null },
      { ...base, id: 'msg-failed', author: { type: 'agent', id: 'not-a-coach', name: 'X' }, parts: [{ type: 'text', text: 'MARK' }], source: { origin: 'turn_error' } },
    );
    const items = (await read(h, sam)).items.filter((item) => item.kind === 'message');
    expect(items.slice(-2)).toMatchObject([
      { id: 'msg-erased', author: null, text: null, removed: true, failed: false, createdAt: '2027-01-17T09:30:00.000Z' },
      { id: 'msg-failed', author: null, text: null, removed: false, failed: true },
    ]);
  });

  it('pages back with before, each item once, to the start', async () => {
    const h = await harness(db);
    const { sam } = await group(h);
    for (let index = 0; index < 5; index += 1) {
      await post(h, sam, `message ${index}`);
      h.clock.now = new Date(h.clock.now.getTime() + 60_000);
    }
    const seen: string[] = [];
    let page = await read(h, sam, '?limit=2');
    seen.push(...page.items.map((item) => item.id));
    for (let tries = 0; page.before !== null && tries < 10; tries += 1) {
      page = await read(h, sam, `?limit=2&before=${page.before}`);
      expect(page.after).toBeNull();
      seen.push(...page.items.map((item) => item.id));
    }
    expect(page.before).toBeNull();
    expect(new Set(seen).size).toBe(seen.length);
    expect(seen).toHaveLength(6); // five messages and Bob's joined line
  });

  it('refuses before with after, another parameter, a broken cursor and another group’s cursor', async () => {
    const h = await harness(db);
    const { sam } = await group(h);
    const page = await read(h, sam);
    const after = page.after ?? '';
    for (const query of [`?before=${after}&after=${after}`, '?limit=0', '?limit=101', '?page=2', '?after=not-a-cursor', '?before=%7B%7D', `?before=${tampered(after)}`]) {
      const answer = await h.request({ method: 'GET', url: `/v1/groups/current/chat${query}`, headers: sam.headers });
      expect(errorOf(answer).code, query).toBe('invalid_request');
    }
    const other = await harness(db);
    const { sam: elsewhere } = await group(other);
    const answer = await other.request({ method: 'GET', url: `/v1/groups/current/chat?after=${after}`, headers: elsewhere.headers });
    expect(errorOf(answer).code).toBe('invalid_request');
  });
});

/** A before cursor of the right group whose event line's time and id are not a time and an id. */
function tampered(after: string): string {
  const { g } = JSON.parse(Buffer.from(after, 'base64url').toString('utf8')) as { g: string };
  return Buffer.from(JSON.stringify({ g, k: 'b', m: 'top', e: { at: 'x', id: 'y' } }), 'utf8').toString('base64url');
}

describe('a poll', () => {
  it('reads Automatos only after the server wrote into the room, once for the whole group', async () => {
    const h = await harness(db);
    const { sam, bob } = await group(h);
    await post(h, sam, 'first');
    const samAfter = (await read(h, sam)).after ?? '';
    const bobAfter = (await read(h, bob)).after ?? '';
    const before = roomReads(h).length;
    expect((await read(h, sam, `?after=${samAfter}`)).items).toEqual([]);
    expect(roomReads(h)).toHaveLength(before);
    await post(h, bob, 'second');
    const samPoll = await read(h, sam, `?after=${samAfter}`);
    const bobPoll = await read(h, bob, `?after=${bobAfter}`);
    expect(samPoll.items.map((item) => item.text)).toEqual(['second']);
    expect(bobPoll.items.map((item) => item.text)).toEqual(['second']);
    expect(roomReads(h)).toHaveLength(before + 1);
    expect((await read(h, sam, `?after=${samPoll.after ?? ''}`)).items).toEqual([]);
  });

  it('sees a changed check-in line again, and a taken-back one in gone', async () => {
    const h = await harness(db);
    const { sam } = await group(h);
    await checkIn(h, sam);
    const first = await read(h, sam);
    const line = first.items.find((item) => item.type === 'check_in');
    await checkIn(h, sam, { ...CHECK_IN, source: 'health' });
    const changed = await read(h, sam, `?after=${first.after ?? ''}`);
    expect(changed.items).toMatchObject([{ id: line?.id, data: { source: 'health' } }]);
    await h.request({ method: 'DELETE', url: '/v1/check-ins/2027-01-17', headers: sam.headers });
    const gone = await read(h, sam, `?after=${changed.after ?? ''}`);
    expect(gone.items).toEqual([]);
    expect(gone.gone).toEqual([line?.id]);
    expect((await read(h, sam)).items.some((item) => item.id === line?.id)).toBe(false);
  });

  it('says more when there are more new lines than the limit', async () => {
    const h = await harness(db);
    const { sam } = await group(h);
    const first = await read(h, sam);
    await joinsNow(h, sam, 'Ana');
    await joinsNow(h, sam, 'Tom');
    const poll = await read(h, sam, `?limit=1&after=${first.after ?? ''}`);
    expect(poll.more).toBe(true);
    expect(poll.items).toHaveLength(1);
    const next = await read(h, sam, `?limit=1&after=${poll.after ?? ''}`);
    expect(next.items).toHaveLength(1);
    expect(next.items[0]?.id).not.toBe(poll.items[0]?.id);
  });

  it('answers with the lines and messages missing when Automatos is down, and asks again next time', async () => {
    const h = await harness(db);
    const { sam, bob } = await group(h);
    await post(h, sam, 'first');
    const after = (await read(h, sam)).after ?? '';
    await post(h, bob, 'second');
    h.core.answerWith(() => Promise.resolve(json(503, {})));
    const down = await read(h, sam, `?after=${after}`);
    expect(down.messages).toBe('missing');
    const newest = await read(h, sam);
    expect(newest.messages).toBe('missing');
    expect(newest.items.every((item) => item.kind === 'event')).toBe(true);
    h.core.answerAsCore();
    expect((await read(h, sam, `?after=${down.after ?? ''}`)).items.map((item) => item.text)).toEqual(['second']);
  });
});
