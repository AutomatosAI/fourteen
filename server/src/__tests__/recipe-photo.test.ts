// What can I cook from this? (PRD-004 US-415; docs/api.md, "Drafts"): a recipe drafted from the person's
// own photo, only with COACH_PHOTOS on. The picture goes with both asks, Chef is told to put no number
// on it, "no food" is 422 picture_refused, and the photo keeps the rules it has in Chef's thread: one
// place, usable again when Chef was never reached, gone with the last group.

import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { json } from '../automatos/__tests__/support/fake-core.js';
import { worldResponder } from '../automatos/__tests__/support/fake-world.js';
import { RECIPE } from '../book/__tests__/support/fixtures.js';
import { answers, chatCalls, REPLY_ID, sentText } from '../drafts/__tests__/support/ahead.js';
import { bareJpeg } from '../photos/__tests__/support/jpegs.js';
import { counts, postPhotoLine, uploaded } from '../photos/__tests__/support/photo-calls.js';
import { leave } from './support/actions.js';
import { bearer, errorOf, harness, type Harness, type HarnessOptions } from './support/harness.js';
import { consented, startGroup, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const PICTURE = { mediaType: 'image/jpeg', data: bareJpeg(1600, 1200).toString('base64') };
const PICKS = { serves: 2, minutes: 30, avoid: 'MARK-AVOID nuts' };

async function ready(options: HarnessOptions = {}): Promise<Readonly<{ h: Harness; sam: Someone }>> {
  const h = await harness(db, { coachPhotos: true, ...options, tuning: { writeBurst: 100, personBurst: 100, ...options.tuning } });
  return { h, sam: await consented(h, 'Sam') };
}

const draft = (h: Harness, who: Someone, photoId: string, more: object = {}) =>
  h.request({ method: 'POST', url: '/v1/recipes/drafts', headers: who.headers, payload: { photoId, ...PICKS, ...more } });

async function useOf(id: string): Promise<string | null> {
  const [row] = (await db.query('SELECT use FROM photos WHERE id = $1', [id])).rows;
  return (row as { use: string | null }).use;
}

describe('a recipe from a photo', () => {
  it('sends Chef the picture with fixed words, and answers a recipe the book keeps as Chef’s', async () => {
    const { h, sam } = await ready();
    const photo = await uploaded(h, sam);
    answers(h, [JSON.stringify(RECIPE)]);
    const answer = await draft(h, sam, photo.id);
    expect([answer.statusCode, answer.json()]).toEqual([200, { draft: RECIPE, replyId: REPLY_ID }]);
    const [call] = chatCalls(h);
    expect(call?.body).toMatchObject({ picture: PICTURE, endUserId: sam.id });
    expect(sentText(call)).toContain('Write a recipe that takes 30 minutes and serves 2.');
    expect(sentText(call)).toContain('no calories, no portion and no weight of anything in it');
    expect(sentText(call)).toContain('"MARK-AVOID nuts"');
    expect(sentText(call)).not.toContain(photo.id);
    expect(await useOf(photo.id)).toBe('coach');
    const kept = await h.request({ method: 'POST', url: '/v1/book', headers: sam.headers, payload: { content: RECIPE, by: 'chef' } });
    expect(kept.json<{ item: { by: string } }>().item.by).toBe('chef');
  });

  it('sends the picture again with the ask again, and not once its person has deleted it', async () => {
    const { h, sam } = await ready();
    const photo = await uploaded(h, sam);
    answers(h, [JSON.stringify({ ...RECIPE, note: 'About 300 calories.' }), JSON.stringify(RECIPE)]);
    expect((await draft(h, sam, photo.id)).statusCode).toBe(200);
    expect(chatCalls(h).map((call) => (call.body as { picture?: object }).picture)).toEqual([PICTURE, PICTURE]);
    const other = await uploaded(h, sam);
    let deleted: Promise<unknown> = Promise.resolve();
    h.core.world.chatLines = () => {
      deleted = db.query('DELETE FROM photos WHERE id = $1', [other.id]);
      return [`d:${JSON.stringify({ type: 'chat-id', chatId: 'chat-x', messageId: REPLY_ID })}`, '0:"Not a recipe."'];
    };
    const gone = await draft(h, sam, other.id);
    await deleted;
    expect([gone.statusCode, errorOf(gone).code]).toEqual([404, 'photo_not_found']);
    expect(chatCalls(h)).toHaveLength(3);
  });

  it('is 422 picture_refused when Chef sees no food, with no second ask', async () => {
    const { h, sam } = await ready();
    const photo = await uploaded(h, sam);
    answers(h, ['{"kind":"no_food"}']);
    const answer = await draft(h, sam, photo.id);
    expect([answer.statusCode, errorOf(answer).code]).toEqual([422, 'picture_refused']);
    expect(chatCalls(h)).toHaveLength(1);
    expect((await h.request({ method: 'POST', url: '/v1/recipes/drafts', headers: sam.headers, payload: { text: 'Soup.' } })).statusCode).toBe(502);
  });
});

describe('the photo', () => {
  it('is refused with COACH_PHOTOS off, and never reaches Chef', async () => {
    const { h, sam } = await ready({ coachPhotos: false });
    const photo = await uploaded(h, sam);
    const answer = await draft(h, sam, photo.id);
    expect([answer.statusCode, errorOf(answer).code]).toEqual([400, 'invalid_request']);
    expect(chatCalls(h)).toHaveLength(0);
    expect(await useOf(photo.id)).toBeNull();
  });

  it('is the person’s own, here, and used nowhere but with Chef; asking again with it is fine', async () => {
    const { h, sam } = await ready();
    const bob = await consented(h, 'Bob');
    await startGroup(h, sam);
    const [mine, his, posted] = [await uploaded(h, sam), await uploaded(h, bob), await uploaded(h, sam)];
    expect((await postPhotoLine(h, sam, { photoId: posted.id, caption: 'Tea' })).statusCode).toBe(201);
    for (const id of [his.id, posted.id, randomUUID()]) {
      const answer = await draft(h, sam, id);
      expect([answer.statusCode, errorOf(answer).code]).toEqual([404, 'photo_not_found']);
    }
    answers(h, [JSON.stringify(RECIPE)]);
    expect((await draft(h, sam, mine.id)).statusCode).toBe(200);
    expect((await draft(h, sam, mine.id, { minutes: 15 })).statusCode).toBe(200);
    expect(errorOf(await postPhotoLine(h, sam, { photoId: mine.id, caption: 'Tea' })).code).toBe('photo_not_found');
    for (const wrong of [{ text: 'x' }, { have: 'eggs' }, { serves: 0 }, { photoId: 'fridge' }]) expect(errorOf(await draft(h, sam, mine.id, wrong)).code).toBe('invalid_request');
  });

  it('needs the wording that names photos', async () => {
    const { h } = await ready();
    const { token } = h.clerk.signUp();
    await h.request({ method: 'GET', url: '/v1/me', headers: bearer(token) });
    await h.request({ method: 'POST', url: '/v1/consent', headers: bearer(token), payload: { version: '2027-01' } });
    const answer = await h.request({ method: 'POST', url: '/v1/recipes/drafts', headers: bearer(token), payload: { photoId: randomUUID(), ...PICKS } });
    expect([answer.statusCode, errorOf(answer).code]).toEqual([403, 'photos_consent_required']);
  });

  it('stays usable when Chef was never reached: the picture refused, or the turns used up', async () => {
    const { h, sam } = await ready({ tuning: { turnsPerDay: 1 } });
    const photo = await uploaded(h, sam);
    const world = worldResponder(h.core.world);
    h.core.answerWith((call, signal) => (call.url.endsWith('/api/chat') ? Promise.resolve(json(422, { detail: 'MARK-UPSTREAM' })) : world(call, signal)));
    const refused = await draft(h, sam, photo.id);
    expect([refused.statusCode, errorOf(refused).code]).toEqual([422, 'picture_refused']);
    expect(refused.payload).not.toContain('MARK');
    expect(await useOf(photo.id)).toBeNull();
    h.core.answerAsCore();
    answers(h, [JSON.stringify(RECIPE)]);
    expect((await draft(h, sam, photo.id)).statusCode).toBe(200);
    const other = await uploaded(h, sam);
    expect((await draft(h, sam, other.id)).statusCode).toBe(429);
    expect(await useOf(other.id)).toBeNull();
  });

  it('goes when its person leaves their last group', async () => {
    const { h, sam } = await ready();
    await startGroup(h, sam);
    const photo = await uploaded(h, sam);
    answers(h, [JSON.stringify(RECIPE)]);
    await draft(h, sam, photo.id);
    expect(await counts(db)).toEqual({ blobs: 1, photos: 1 });
    expect((await leave(h, sam)).statusCode).toBe(204);
    expect(await counts(db)).toEqual({ blobs: 0, photos: 0 });
  });
});
