// Photos (US-209) over their life: gone on leaving, on delete all, after 90 days and, unattached,
// after a day; a reported photo's picture kept with the report; and the coaches, only while
// COACH_PHOTOS is on: a food photo in Chef's thread, and a photo with a post that mentions a coach,
// with that one message only (a reply to it sends words). A photo line is never given to a coach.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { json, type RecordedCall } from '../../automatos/__tests__/support/fake-core.js';
import { worldResponder } from '../../automatos/__tests__/support/fake-world.js';
import {
  deleteAll,
  leave,
  postMessage,
  report,
  timeline,
} from '../../__tests__/support/actions.js';
import {
  errorOf,
  harness,
  type Harness,
  type HarnessOptions,
} from '../../__tests__/support/harness.js';
import type { Someone } from '../../__tests__/support/people.js';
import { testDb, type TestDb } from '../../__tests__/support/pglite-db.js';
import { joinsNow, seasonGroup, setClock } from '../../__tests__/support/season.js';
import { bareJpeg } from './support/jpegs.js';
import { counts, postPhotoLine, readPhoto, uploaded } from './support/photo-calls.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const TUNING = { tuning: { writeBurst: 100, postBurst: 100 } };

async function pair(
  options: HarnessOptions = {},
): Promise<Readonly<{ h: Harness; sam: Someone; bob: Someone }>> {
  const h = await harness(db, { ...TUNING, ...options });
  setClock(h, '2027-01-12T09:00:00Z');
  const { sam } = await seasonGroup(h);
  const bob = await joinsNow(h, sam, 'Bob');
  setClock(h, '2027-01-12T10:00:00Z');
  return { h, sam, bob };
}

async function photoLine(
  h: Harness,
  who: Someone,
  caption = 'MARK-CAPTION',
): Promise<Readonly<{ photoId: string; lineId: string }>> {
  const photo = await uploaded(h, who);
  const answer = await postPhotoLine(h, who, { photoId: photo.id, caption });
  expect(answer.statusCode).toBe(201);
  return { photoId: photo.id, lineId: answer.json<{ item: { id: string } }>().item.id };
}

const chatCalls = (h: Harness): RecordedCall[] =>
  h.core.calls().filter((call) => call.url.endsWith('/api/chat'));
const roomPosts = (h: Harness): RecordedCall[] =>
  h.core
    .calls()
    .filter(
      (call) => call.method === 'POST' && /\/api\/product-rooms\/[^/]+\/messages$/.test(call.url),
    );
const STORED = bareJpeg(1600, 1200).toString('base64');

const chefTurn = (h: Harness, who: Someone, photoId: string, text = 'Lunch?') =>
  h.request({
    method: 'POST',
    url: '/v1/coaches/chef/turns',
    headers: who.headers,
    payload: { text, photoId },
  });

async function useOf(photoId: string): Promise<string | null> {
  const result = await db.query('SELECT use FROM photos WHERE id = $1', [photoId]);
  return (result.rows[0] as { use: string | null }).use;
}

describe('a photo goes', () => {
  it('when its person leaves the group, with its line', async () => {
    const { h, sam, bob } = await pair();
    const { lineId } = await photoLine(h, bob);
    expect((await leave(h, bob)).statusCode).toBe(204);
    expect(await counts(db)).toEqual({ blobs: 0, photos: 0 });
    expect((await timeline(h, sam)).items.map((item) => item.id)).not.toContain(lineId);
  });

  it('when its person leaves the group, the ones they sent Chef too', async () => {
    const { h, bob } = await pair({ coachPhotos: true });
    const photo = await uploaded(h, bob);
    const turn = await chefTurn(h, bob, photo.id);
    expect(turn.statusCode).toBe(200);
    expect(await useOf(photo.id)).toBe('coach');
    expect((await leave(h, bob)).statusCode).toBe(204);
    expect(await counts(db)).toEqual({ blobs: 0, photos: 0 });
  });

  it('when its person deletes all their data', async () => {
    const { h, bob } = await pair();
    await photoLine(h, bob);
    await uploaded(h, bob);
    expect((await deleteAll(h, bob)).statusCode).toBeLessThan(300);
    await h.idle();
    await h.jobs();
    expect(await counts(db)).toEqual({ blobs: 0, photos: 0 });
  });

  it('unattached, after a day; attached, after 90 days with its line', async () => {
    const { h, sam } = await pair();
    const { lineId } = await photoLine(h, sam);
    await uploaded(h, sam);
    setClock(h, '2027-01-13T10:00:01Z');
    await h.jobs();
    expect(await counts(db)).toEqual({ blobs: 1, photos: 1 });
    setClock(h, '2027-04-12T10:00:01Z');
    await h.jobs();
    expect(await counts(db)).toEqual({ blobs: 0, photos: 0 });
    expect((await timeline(h, sam)).items.map((item) => item.id)).not.toContain(lineId);
    expect(h.logs.some((line) => line.includes('"event":"photos.expired"'))).toBe(true);
  });
});

describe('a reported photo', () => {
  it('keeps its picture with the report after the photo is gone, and lets it go with the report', async () => {
    const { h, sam, bob } = await pair();
    const { photoId, lineId } = await photoLine(h, bob);
    expect((await report(h, sam, { itemId: lineId, reason: 'offensive' })).statusCode).toBe(201);
    expect(await counts(db)).toEqual({ blobs: 2, photos: 1 });
    expect(
      (await h.request({ method: 'DELETE', url: `/v1/photos/${photoId}`, headers: bob.headers }))
        .statusCode,
    ).toBe(204);
    expect(await counts(db)).toEqual({ blobs: 1, photos: 0 });
    setClock(h, '2027-04-12T10:00:01Z');
    await h.jobs();
    expect(await counts(db)).toEqual({ blobs: 0, photos: 0 });
  });
});

describe('the coaches with COACH_PHOTOS off', () => {
  it('says so in GET /v1/me, and refuses a photo with a turn or with a post', async () => {
    const { h, sam } = await pair();
    expect(
      (await h.request({ method: 'GET', url: '/v1/me', headers: sam.headers })).json(),
    ).toMatchObject({ capabilities: { chefPhotos: false } });
    const photo = await uploaded(h, sam);
    const turn = await h.request({
      method: 'POST',
      url: '/v1/coaches/chef/turns',
      headers: sam.headers,
      payload: { text: 'Lunch?', photoId: photo.id },
    });
    expect(errorOf(turn).code).toBe('invalid_request');
    const post = await postMessage(h, sam, {
      text: 'Chef?',
      photoId: photo.id,
      mentions: [{ type: 'coach', coach: 'chef' }],
    });
    expect(errorOf(post).code).toBe('invalid_request');
    expect(chatCalls(h)).toEqual([]);
  });

  it('never gives a coach a photo line or its caption', async () => {
    const { h, sam } = await pair();
    await photoLine(h, sam);
    await postMessage(h, sam, {
      text: 'Auto, how are we doing?',
      mentions: [{ type: 'coach', coach: 'auto' }],
    });
    const body = roomPosts(h).at(-1)?.body as { appContext: string; picture?: unknown };
    expect(body.appContext).not.toContain('MARK-CAPTION');
    expect(body.appContext.toLowerCase()).not.toContain('photo');
    expect(body.picture).toBeUndefined();
  });
});

describe('the coaches with COACH_PHOTOS on', () => {
  it("sends Chef the stored picture with the turn, only Chef, and says one sentence for core's 422", async () => {
    const { h, sam } = await pair({ coachPhotos: true });
    expect(
      (await h.request({ method: 'GET', url: '/v1/me', headers: sam.headers })).json(),
    ).toMatchObject({ capabilities: { chefPhotos: true } });
    const photo = await uploaded(h, sam);
    const turn = await h.request({
      method: 'POST',
      url: '/v1/coaches/chef/turns',
      headers: sam.headers,
      payload: { text: 'Lunch?', photoId: photo.id },
    });
    expect(turn.statusCode).toBe(200);
    expect(chatCalls(h).at(-1)?.body).toMatchObject({
      picture: { mediaType: 'image/jpeg', data: STORED },
    });
    const other = await uploaded(h, sam);
    const trainer = await h.request({
      method: 'POST',
      url: '/v1/coaches/trainer/turns',
      headers: sam.headers,
      payload: { text: 'Legs?', photoId: other.id },
    });
    expect(errorOf(trainer).code).toBe('invalid_request');
    const world = worldResponder(h.core.world);
    h.core.answerWith((call, signal) =>
      call.url.endsWith('/api/chat')
        ? Promise.resolve(json(422, { detail: 'MARK-UPSTREAM' }))
        : world(call, signal),
    );
    const refused = await h.request({
      method: 'POST',
      url: '/v1/coaches/chef/turns',
      headers: sam.headers,
      payload: { text: 'This?', photoId: other.id },
    });
    expect([refused.statusCode, errorOf(refused).code]).toEqual([422, 'picture_refused']);
    expect(refused.payload).not.toContain('MARK-UPSTREAM');
    expect((await readPhoto(h, sam, photo.id)).statusCode).toBe(200);
    expect(await useOf(other.id)).toBeNull();
  });

  it('leaves a photo usable when the turn is refused before it reaches Chef', async () => {
    const { h, sam } = await pair({
      coachPhotos: true,
      tuning: { ...TUNING.tuning, turnsPerDay: 1 },
    });
    const first = await uploaded(h, sam);
    expect((await chefTurn(h, sam, first.id)).statusCode).toBe(200);
    const photo = await uploaded(h, sam);
    const over = await chefTurn(h, sam, photo.id, 'And this?');
    expect(over.statusCode).toBe(429);
    expect(await useOf(photo.id)).toBeNull();
    expect((await postPhotoLine(h, sam, { photoId: photo.id, caption: 'Tea' })).statusCode).toBe(
      201,
    );
  });

  it('sends the picture with a post that mentions a coach, shows it on the message, and never again with a reply', async () => {
    const { h, sam, bob } = await pair({ coachPhotos: true });
    const photo = await uploaded(h, sam);
    const post = await postMessage(h, sam, {
      text: '',
      photoId: photo.id,
      alt: 'Pasta',
      mentions: [{ type: 'coach', coach: 'chef' }],
    });
    expect(post.statusCode).toBe(200);
    expect(roomPosts(h).at(-1)?.body).toMatchObject({
      picture: { mediaType: 'image/jpeg', data: STORED },
    });
    const message = (await timeline(h, bob)).items.find(
      (item) => item.kind === 'message' && (item as { photo?: unknown }).photo !== null,
    );
    expect(message).toMatchObject({ photo: { id: photo.id, alt: 'Pasta' } });
    expect((await readPhoto(h, bob, photo.id)).statusCode).toBe(200);
    await postMessage(h, bob, {
      text: 'Chef, is that enough?',
      replyTo: message?.id,
      mentions: [{ type: 'coach', coach: 'chef' }],
    });
    const reply = roomPosts(h).at(-1)?.body as { replyTo?: unknown; picture?: unknown };
    expect(reply.replyTo).toBe(message?.id);
    expect(reply.picture).toBeUndefined();
    await postMessage(h, sam, {
      text: 'Chef, and mine?',
      replyTo: message?.id,
      mentions: [{ type: 'coach', coach: 'chef' }],
    });
    expect((roomPosts(h).at(-1)?.body as { picture?: unknown }).picture).toBeUndefined();
  });
});
