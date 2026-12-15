// The book (docs/api.md, "The book"): a person's own workouts and recipes, the group's (what its
// members shared), its line in the chat, taking an item out (the one who added it, or the owner), a
// copy, the cap of 100, and every way an item leaves the group's book: unsharing, deleting it,
// leaving, being removed and a block, with copies others saved staying, with no name on them.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { RECIPE, WORKOUT } from '../book/__tests__/support/fixtures.js';
import { BOOK_MAX } from '../book/store.js';
import type { PersonId } from '../people/ids.js';
import { block, leave, memberIdOf, removeMember, report, timeline, type TimelineItem } from './support/actions.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import { consented, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { joinsNow, seasonGroup, setClock } from './support/season.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

type Item = Readonly<{ id: string; content: unknown; by: string | null; shared: boolean; addedBy: { memberId: string; displayName: string; you: boolean } | null; createdAt: string }>;
type Book = Readonly<{ mine: Item[]; group: Item[] }>;
type Three = Readonly<{ sam: Someone; bob: Someone; ana: Someone }>;

const TUNING = { tuning: { writeBurst: 200 } };

async function three(h: Harness): Promise<Three> {
  setClock(h, '2027-01-12T10:00:00Z');
  const { sam } = await seasonGroup(h);
  return { sam, bob: await joinsNow(h, sam, 'Bob'), ana: await joinsNow(h, sam, 'Ana') };
}

async function bookOf(h: Harness, who: Someone): Promise<Book> {
  const answer = await h.request({ method: 'GET', url: '/v1/book', headers: who.headers });
  expect(answer.statusCode).toBe(200);
  return answer.json<Book>();
}

async function added(h: Harness, who: Someone, content: object = WORKOUT, by: string | null = 'trainer'): Promise<Item> {
  const answer = await h.request({ method: 'POST', url: '/v1/book', headers: who.headers, payload: { content, by } });
  expect(answer.statusCode).toBe(201);
  return answer.json<{ item: Item }>().item;
}

const share = (h: Harness, who: Someone, id: string, method: 'PUT' | 'DELETE' = 'PUT') =>
  h.request({ method, url: `/v1/book/${id}/share`, headers: who.headers });

const bookLines = (items: readonly TimelineItem[]): TimelineItem[] => items.filter((item) => item.type === 'book');

describe('a person’s own book', () => {
  it('keeps a workout or a recipe, newest first, checked by the draft’s schema', async () => {
    const h = await harness(db, TUNING);
    const sam = await consented(h, 'Sam');
    const first = await added(h, sam);
    setClock(h, '2026-12-13T11:00:00Z');
    const second = await added(h, sam, RECIPE, null);
    expect(first).toMatchObject({ content: WORKOUT, by: 'trainer', shared: false, addedBy: null });
    expect((await bookOf(h, sam)).mine.map((item) => item.id)).toEqual([second.id, first.id]);
    expect((await bookOf(h, sam)).group).toEqual([]);
    for (const payload of [
      { content: { ...WORKOUT, kcal: 300 }, by: null },
      { content: { ...RECIPE, note: 'Only 300 calories.' }, by: null },
      { content: WORKOUT, by: 'auto' },
      { content: WORKOUT, by: null, extra: true },
    ]) {
      expect(errorOf(await h.request({ method: 'POST', url: '/v1/book', headers: sam.headers, payload })).code).toBe('invalid_request');
    }
  });

  it(`holds at most ${BOOK_MAX}: one more is 409 book_full`, async () => {
    const h = await harness(db, TUNING);
    const sam = await consented(h, 'Sam');
    for (let index = 1; index < BOOK_MAX; index += 1) await h.deps.chat.book.add(sam.id as PersonId, RECIPE, null, h.clock.now);
    await added(h, sam, RECIPE);
    const full = await h.request({ method: 'POST', url: '/v1/book', headers: sam.headers, payload: { content: RECIPE, by: null } });
    expect(full.statusCode).toBe(409);
    expect(errorOf(full).code).toBe('book_full');
  });

  it('deletes one’s own item only; another’s id or none is still 204, and a bad id 400', async () => {
    const h = await harness(db, TUNING);
    const sam = await consented(h, 'Sam');
    const bob = await consented(h, 'Bob');
    const item = await added(h, sam);
    expect((await h.request({ method: 'DELETE', url: `/v1/book/${item.id}`, headers: bob.headers })).statusCode).toBe(204);
    expect((await bookOf(h, sam)).mine).toHaveLength(1);
    expect((await h.request({ method: 'DELETE', url: `/v1/book/${item.id}`, headers: sam.headers })).statusCode).toBe(204);
    expect((await bookOf(h, sam)).mine).toHaveLength(0);
    expect(errorOf(await h.request({ method: 'DELETE', url: '/v1/book/nope', headers: sam.headers })).code).toBe('invalid_request');
  });
});

describe('the group’s book', () => {
  it('shares an item: the group sees it, who added it and a line in the chat with no words of it but the title', async () => {
    const h = await harness(db, TUNING);
    const { sam, bob } = await three(h);
    const item = await added(h, sam);
    expect((await share(h, sam, item.id)).statusCode).toBe(204);
    expect((await share(h, sam, item.id)).statusCode).toBe(204);
    const seen = await bookOf(h, bob);
    expect(seen.group).toEqual([{ ...item, shared: true, addedBy: { memberId: await memberIdOf(h, sam), displayName: 'Sam', you: false } }]);
    expect((await bookOf(h, sam)).mine[0]).toMatchObject({ shared: true, addedBy: { displayName: 'Sam', you: true } });
    const lines = bookLines((await timeline(h, bob)).items);
    expect(lines).toHaveLength(1);
    expect(lines[0]?.data).toEqual({
      member: { memberId: await memberIdOf(h, sam), displayName: 'Sam', you: false },
      kind: 'workout',
      title: WORKOUT.title,
      itemId: item.id,
      cheers: { count: 0, you: false, by: [] },
    });
  });

  it('refuses to share what is not one’s own (404 item_not_found) or with no group (404 no_group)', async () => {
    const h = await harness(db, TUNING);
    const { sam, bob } = await three(h);
    const item = await added(h, sam);
    expect(errorOf(await share(h, bob, item.id)).code).toBe('item_not_found');
    const loner = await consented(h, 'Lou');
    const own = await added(h, loner);
    expect(errorOf(await share(h, loner, own.id)).code).toBe('no_group');
  });

  it('is taken out by the one who added it or the owner, not another member; the line goes in the next poll', async () => {
    const h = await harness(db, TUNING);
    const { sam, bob, ana } = await three(h);
    const item = await added(h, bob);
    await share(h, bob, item.id);
    const page = await timeline(h, ana);
    const line = bookLines(page.items)[0];
    const refused = await share(h, ana, item.id, 'DELETE');
    expect(refused.statusCode).toBe(403);
    expect(errorOf(refused).code).toBe('owner_only');
    expect((await share(h, sam, item.id, 'DELETE')).statusCode).toBe(204);
    expect((await bookOf(h, ana)).group).toEqual([]);
    expect((await bookOf(h, bob)).mine[0]).toMatchObject({ shared: false, addedBy: null });
    const poll = await timeline(h, ana, `?after=${page.after ?? ''}`);
    expect(poll.gone).toContain(line?.id);
    const kept = await db.query("SELECT data ->> 'title' AS title FROM chat_events WHERE type = 'book'");
    expect(kept.rows).toEqual([{ title: '' }]);
    await share(h, bob, item.id);
    expect((await share(h, bob, item.id, 'DELETE')).statusCode).toBe(204);
  });

  it('copies one in the group’s book as one’s own: `by` stays, who added it does not', async () => {
    const h = await harness(db, TUNING);
    const { sam, ana } = await three(h);
    const item = await added(h, sam, RECIPE, 'chef');
    const notShared = await h.request({ method: 'POST', url: `/v1/book/${item.id}/copy`, headers: ana.headers });
    expect(errorOf(notShared).code).toBe('item_not_found');
    await share(h, sam, item.id);
    const copy = await h.request({ method: 'POST', url: `/v1/book/${item.id}/copy`, headers: ana.headers });
    expect(copy.statusCode).toBe(201);
    expect(copy.json<{ item: Item }>().item).toMatchObject({ content: RECIPE, by: 'chef', shared: false, addedBy: null });
    expect(copy.json<{ item: Item }>().item.id).not.toBe(item.id);
  });

  it('loses a deleted item and its line', async () => {
    const h = await harness(db, TUNING);
    const { sam, bob } = await three(h);
    const item = await added(h, sam);
    await share(h, sam, item.id);
    await h.request({ method: 'DELETE', url: `/v1/book/${item.id}`, headers: sam.headers });
    expect((await bookOf(h, bob)).group).toEqual([]);
    expect(bookLines((await timeline(h, bob)).items)).toEqual([]);
  });
});

describe('leaving, removal and blocks', () => {
  async function sharedWithCopy(h: Harness): Promise<Three & Readonly<{ item: Item }>> {
    const people = await three(h);
    const item = await added(h, people.bob, WORKOUT, 'trainer');
    await share(h, people.bob, item.id);
    expect((await h.request({ method: 'POST', url: `/v1/book/${item.id}/copy`, headers: people.ana.headers })).statusCode).toBe(201);
    return { ...people, item };
  }

  it('takes a shared item out when its owner leaves; a copy stays, with no name on it', async () => {
    const h = await harness(db, TUNING);
    const { bob, ana } = await sharedWithCopy(h);
    expect((await leave(h, bob)).statusCode).toBeLessThan(300);
    await h.idle();
    const anas = await bookOf(h, ana);
    expect(anas.group).toEqual([]);
    expect(anas.mine).toEqual([expect.objectContaining({ content: WORKOUT, by: 'trainer', addedBy: null, shared: false })]);
    expect(bookLines((await timeline(h, ana)).items)).toEqual([]);
    expect((await bookOf(h, bob)).mine[0]).toMatchObject({ shared: false });
  });

  it('takes a shared item out when the owner removes its owner', async () => {
    const h = await harness(db, TUNING);
    const { sam, bob, ana } = await sharedWithCopy(h);
    expect((await removeMember(h, sam, await memberIdOf(h, bob))).statusCode).toBeLessThan(300);
    await h.idle();
    expect((await bookOf(h, ana)).group).toEqual([]);
    expect((await bookOf(h, ana)).mine).toHaveLength(1);
  });

  it('hides a shared item and its line between two people when one blocked the other, both ways', async () => {
    const h = await harness(db, TUNING);
    const { sam, bob, ana } = await three(h);
    const bobs = await added(h, bob);
    const anas = await added(h, ana, RECIPE);
    await share(h, bob, bobs.id);
    await share(h, ana, anas.id);
    expect((await block(h, ana, await memberIdOf(h, bob))).statusCode).toBe(204);
    expect((await bookOf(h, ana)).group.map((item) => item.id)).toEqual([anas.id]);
    expect((await bookOf(h, bob)).group.map((item) => item.id)).toEqual([bobs.id]);
    expect((await bookOf(h, sam)).group).toHaveLength(2);
    expect(bookLines((await timeline(h, bob)).items).map((line) => line.data?.itemId)).toEqual([bobs.id]);
    const copy = await h.request({ method: 'POST', url: `/v1/book/${anas.id}/copy`, headers: bob.headers });
    expect(errorOf(copy).code).toBe('item_not_found');
  });
});

describe('a report of a book item', () => {
  it('keeps the item’s words and its writer; one the reporter cannot see is 404', async () => {
    const h = await harness(db, TUNING);
    const { sam, bob, ana } = await three(h);
    const item = await added(h, bob, RECIPE, 'chef');
    const hidden = await added(h, sam);
    await share(h, bob, item.id);
    const made = await report(h, ana, { target: { type: 'book', id: item.id }, reason: 'inaccurate' });
    expect(made.statusCode).toBe(201);
    const again = await report(h, ana, { target: { type: 'book', id: item.id }, reason: 'inaccurate' });
    expect(again.statusCode).toBe(200);
    const kept = await db.query('SELECT target, target_id, author_person_id, author_coach, words FROM reports');
    expect(kept.rows).toEqual([
      { target: 'book', target_id: item.id, author_person_id: bob.id, author_coach: 'chef', words: expect.stringContaining(RECIPE.title) as unknown },
    ]);
    expect(errorOf(await report(h, ana, { target: { type: 'book', id: hidden.id }, reason: 'other' })).code).toBe('item_not_found');
    expect((await report(h, sam, { target: { type: 'book', id: hidden.id }, reason: 'other' })).statusCode).toBe(201);
    expect(h.logs.join('\n')).not.toContain(RECIPE.title);
  });
});
