// The book (docs/api.md, "The book"): a person's own workouts and recipes, the group's (what its
// members shared), its line in the chat, taking an item out (the one who added it, or the owner), a
// copy, the cap of 100, and every way an item leaves the group's book: unsharing, deleting it,
// leaving, being removed and a block, with copies others saved staying, with no name on them. Who
// wrote it (`by`) is a claim the server checks against its receipts of the coaches' drafts; content
// over its size is a 400 in words, never the database's refusal.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { RECIPE, WORKOUT } from '../book/__tests__/support/fixtures.js';
import { bookContent, CONTENT_MAX_BYTES, contentBytesOf, type Content } from '../book/content.js';
import { BOOK_MAX } from '../book/store.js';
import { DAY_MS } from '../chat/coach-store.js';
import { MESSAGES } from '../strings.js';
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

/** The receipt the server keeps when the coach answers the person's draft of this content. */
async function witnessed(h: Harness, who: Someone, content: object, coach: 'trainer' | 'chef'): Promise<void> {
  await h.deps.chat.receipts.keep(who.id as PersonId, coach, bookContent.parse(content), h.clock.now);
}

/** An item kept; one the person says a coach wrote is a draft the coach did write (its receipt kept
 * first), so these tests are about the book and not about the check of `by` (below). */
async function added(h: Harness, who: Someone, content: object = WORKOUT, by: string | null = 'trainer'): Promise<Item> {
  if (by === 'trainer' || by === 'chef') await witnessed(h, who, content, by);
  const answer = await h.request({ method: 'POST', url: '/v1/book', headers: who.headers, payload: { content, by } });
  expect(answer.statusCode).toBe(201);
  return answer.json<{ item: Item }>().item;
}

const share = (h: Harness, who: Someone, id: string, method: 'PUT' | 'DELETE' = 'PUT') =>
  h.request({ method, url: `/v1/book/${id}/share`, headers: who.headers });

/** A recipe inside every field's limit whose compact JSON fits the request's 16 KB, but whose jsonb
 * text (a space after every colon and comma) is over the table's 16,384 bytes. */
function justOverTheTable(): object {
  const wide = '\u6F22';
  const ingredients = Array.from({ length: 25 }, () => ({ item: wide.repeat(60), amount: wide.repeat(30) }));
  const steps = Array.from({ length: 10 }, () => wide.repeat(280));
  for (let extra = 1; extra <= 560; extra += 1) {
    const tail = 'x'.repeat(extra);
    const content = { ...RECIPE, ingredients, steps: [...steps, tail.slice(0, 280), ...(extra > 280 ? [tail.slice(280)] : [])] };
    if (contentBytesOf(content) > CONTENT_MAX_BYTES) return content;
  }
  throw new Error('No such recipe.');
}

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

  it('refuses content the request limit lets through but the table cannot hold: a 400 in words, never a 500', async () => {
    const h = await harness(db, TUNING);
    const sam = await consented(h, 'Sam');
    const content = justOverTheTable();
    const body = { content, by: null };
    expect(Buffer.byteLength(JSON.stringify(body))).toBeLessThanOrEqual(16 * 1024);
    const printed = await db.query('SELECT octet_length($1::jsonb::text) AS bytes', [JSON.stringify(content)]);
    expect((printed.rows[0] as { bytes: number }).bytes).toBeGreaterThan(CONTENT_MAX_BYTES);
    const refused = await h.request({ method: 'POST', url: '/v1/book', headers: sam.headers, payload: body });
    expect(refused.statusCode).toBe(400);
    expect(errorOf(refused)).toMatchObject({ code: 'invalid_request', message: MESSAGES.contentTooLong });
    expect((await bookOf(h, sam)).mine).toEqual([]);
  });

  it('counts a content’s bytes as Postgres prints its jsonb', async () => {
    for (const content of [justOverTheTable(), RECIPE, WORKOUT, { ...RECIPE, steps: ['Heat the oven to 200\u00B0C, "fan".'] }]) {
      const printed = await db.query('SELECT octet_length($1::jsonb::text) AS bytes', [JSON.stringify(content)]);
      expect(contentBytesOf(content as Content)).toBe((printed.rows[0] as { bytes: number }).bytes);
    }
  });
});

describe('who wrote it (`by`): a claim the server checks', () => {
  const post = (h: Harness, who: Someone, content: object, by: string | null) =>
    h.request({ method: 'POST', url: '/v1/book', headers: who.headers, payload: { content, by } });
  const byOf = async (h: Harness, who: Someone, content: object, by: string | null): Promise<string | null> => {
    const answer = await post(h, who, content, by);
    expect(answer.statusCode).toBe(201);
    return answer.json<{ item: Item }>().item.by;
  };

  it('keeps a coach only for content that coach drafted for the person in the last day; anything else is kept as null', async () => {
    const h = await harness(db, TUNING);
    const sam = await consented(h, 'Sam');
    const bob = await consented(h, 'Bob');
    expect(await byOf(h, sam, WORKOUT, 'trainer')).toBeNull();
    expect(await byOf(h, sam, RECIPE, 'app')).toBeNull();
    await witnessed(h, sam, WORKOUT, 'trainer');
    expect(await byOf(h, sam, WORKOUT, 'chef')).toBeNull();
    expect(await byOf(h, bob, WORKOUT, 'trainer')).toBeNull();
    expect(await byOf(h, sam, { ...WORKOUT, title: 'My own legs' }, 'trainer')).toBeNull();
    expect(await byOf(h, sam, { ...WORKOUT, title: `  ${WORKOUT.title} ` }, 'trainer')).toBe('trainer');
    expect(await byOf(h, sam, WORKOUT, null)).toBeNull();
    setClock(h, new Date(h.clock.now.getTime() + DAY_MS + 1000).toISOString());
    expect(await byOf(h, sam, WORKOUT, 'trainer')).toBeNull();
    expect((await db.query('SELECT 1 FROM draft_receipts')).rows).toHaveLength(1);
    await h.jobs();
    expect((await db.query('SELECT 1 FROM draft_receipts')).rows).toHaveLength(0);
  });

  it('keeps a recipe’s foods, and a recipe from a phone that sends none or null stays as before (PRD-005 US-505)', async () => {
    const h = await harness(db, TUNING);
    const sam = await consented(h, 'Sam');
    const food = { id: 12345, grams: 800 };
    const withFoods = { ...RECIPE, ingredients: [{ item: 'chicken thighs', amount: '8', food }, { item: 'salt', amount: null, food: null }] };
    await witnessed(h, sam, withFoods, 'chef');
    const kept = (await post(h, sam, withFoods, 'chef')).json<{ item: Item }>().item;
    expect(kept).toMatchObject({ by: 'chef', content: { ingredients: [{ item: 'chicken thighs', amount: '8', food }, { item: 'salt', amount: null }] } });
    expect((await post(h, sam, RECIPE, null)).json<{ item: Item }>().item.content).toEqual(RECIPE);
    await witnessed(h, sam, RECIPE, 'chef');
    const nulls = { ...RECIPE, ingredients: RECIPE.ingredients.map((one) => ({ ...one, food: null })) };
    expect(await byOf(h, sam, nulls, 'chef')).toBe('chef');
    const bad = await post(h, sam, { ...RECIPE, ingredients: [{ item: 'egg', amount: '2', food: { id: 1, grams: 0 } }] }, null);
    expect(errorOf(bad).code).toBe('invalid_request');
  });

  it('names no coach in a report of words a person labelled as the coach’s', async () => {
    const h = await harness(db, TUNING);
    const { bob, ana } = await three(h);
    const item = (await post(h, bob, { ...RECIPE, title: 'Chef says hello' }, 'chef')).json<{ item: Item }>().item;
    await share(h, bob, item.id);
    expect((await report(h, ana, { target: { type: 'book', id: item.id }, reason: 'inaccurate' })).statusCode).toBe(201);
    expect((await db.query('SELECT author_person_id, author_coach FROM reports')).rows).toEqual([{ author_person_id: bob.id, author_coach: null }]);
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

  it('takes the line back whatever the case of the id in the address', async () => {
    const h = await harness(db, TUNING);
    const { sam, bob } = await three(h);
    const [first, second] = [await added(h, sam), await added(h, sam)];
    for (const item of [first, second]) await share(h, sam, item.id);
    expect(bookLines((await timeline(h, bob)).items)).toHaveLength(2);
    expect((await share(h, sam, first.id.toUpperCase(), 'DELETE')).statusCode).toBe(204);
    expect((await h.request({ method: 'DELETE', url: `/v1/book/${second.id.toUpperCase()}`, headers: sam.headers })).statusCode).toBe(204);
    expect((await bookOf(h, bob)).group).toEqual([]);
    expect(bookLines((await timeline(h, bob)).items)).toEqual([]);
  });

  it('takes the line back on a delete even when the item no longer says it is shared', async () => {
    const h = await harness(db, TUNING);
    const { sam, bob } = await three(h);
    const item = await added(h, sam);
    await share(h, sam, item.id);
    const page = await timeline(h, bob);
    const line = bookLines(page.items)[0];
    // What a delete met when a share wrote its line between the delete's first read and its lock.
    await db.query('DELETE FROM book_shares WHERE item_id = $1', [item.id]);
    expect((await h.request({ method: 'DELETE', url: `/v1/book/${item.id}`, headers: sam.headers })).statusCode).toBe(204);
    expect((await timeline(h, bob, `?after=${page.after ?? ''}`)).gone).toContain(line?.id);
    expect((await db.query("SELECT data ->> 'title' AS title FROM chat_events WHERE type = 'book' AND removed_at IS NULL")).rows).toEqual([]);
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
