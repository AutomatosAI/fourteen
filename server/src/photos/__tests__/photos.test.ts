// Photos (US-209): the upload (consent, the client key, the hard 2 MiB limit, JPEG only, the size
// cap, what is stripped, the day's limits), the read (who may see it, the headers), a photo line in
// the group's chat, and the picture on a check-in. docs/api.md, "Photos".

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { errorOf, harness, type Harness } from '../../__tests__/support/harness.js';
import { block, memberIdOf, putSharing, timeline } from '../../__tests__/support/actions.js';
import { signedUp, type Someone } from '../../__tests__/support/people.js';
import { testDb, type TestDb } from '../../__tests__/support/pglite-db.js';
import { checkIn, joinsNow, seasonGroup, setClock } from '../../__tests__/support/season.js';
import { PHOTO_MESSAGES } from '../failures.js';
import { bareJpeg, holdsMarker, jpeg, PNG } from './support/jpegs.js';
import {
  counts,
  deleteCheckInPhoto,
  deletePhoto,
  postPhotoLine,
  putCheckInPhoto,
  readPhoto,
  upload,
  uploaded,
} from './support/photo-calls.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const TODAY = '2027-01-12';
const SESSION = Object.freeze({
  startedAt: '2027-01-12T07:00:00Z',
  minutes: 42,
  type: 'run',
  source: 'manual',
});
const APP1 = 0xe1;
const APP13 = 0xed;
const COM = 0xfe;

type Three = Readonly<{ sam: Someone; bob: Someone; ana: Someone }>;

async function three(h: Harness): Promise<Three> {
  setClock(h, '2027-01-12T09:00:00Z');
  const { sam } = await seasonGroup(h);
  const bob = await joinsNow(h, sam, 'Bob');
  const ana = await joinsNow(h, sam, 'Ana');
  setClock(h, '2027-01-12T10:00:00Z');
  return { sam, bob, ana };
}

const busy = { tuning: { writeBurst: 100, postBurst: 100, personBurst: 1000 } };

describe('POST /v1/photos', () => {
  it('keeps a JPEG with every metadata segment stripped, and answers its id and size', async () => {
    const h = await harness(db);
    const { sam } = await three(h);
    const sent = jpeg({ width: 1600, height: 1200 });
    expect([APP1, APP13, COM].every((marker) => holdsMarker(sent, marker))).toBe(true);
    const answer = await upload(h, sam, sent);
    expect(answer.statusCode).toBe(201);
    const { photo } = answer.json<{ photo: { id: string; width: number; height: number } }>();
    expect(photo).toMatchObject({ width: 1600, height: 1200 });
    const read = await readPhoto(h, sam, photo.id);
    expect(read.statusCode).toBe(200);
    expect(read.rawPayload.equals(bareJpeg(1600, 1200))).toBe(true);
    expect([APP1, APP13, COM].some((marker) => holdsMarker(read.rawPayload, marker))).toBe(false);
    expect(read.headers).toMatchObject({
      'content-type': 'image/jpeg',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'",
    });
    expect(h.logs.filter((line) => line.includes('"event":"photo.uploaded"'))).toHaveLength(1);
  });

  it('answers the same photo for the same client key, and keeps one', async () => {
    const h = await harness(db);
    const { sam } = await three(h);
    const first = await upload(h, sam, jpeg(), 'key-1');
    const again = await upload(h, sam, jpeg(), 'key-1');
    expect([first.statusCode, again.statusCode]).toEqual([201, 200]);
    expect(again.json()).toEqual(first.json());
    expect(await counts(db)).toEqual({ blobs: 1, photos: 1 });
  });

  it('decides the kind from the bytes, not the header, and refuses what is not a JPEG', async () => {
    const h = await harness(db);
    const { sam } = await three(h);
    expect((await upload(h, sam, jpeg(), undefined, 'application/octet-stream')).statusCode).toBe(
      201,
    );
    expect(errorOf(await upload(h, sam, PNG, undefined, 'image/jpeg')).code).toBe(
      'photo_not_supported',
    );
    expect((await upload(h, sam, PNG)).statusCode).toBe(415);
    expect(errorOf(await upload(h, sam, jpeg({ end: false }).subarray(0, 40))).code).toBe(
      'photo_not_supported',
    );
  });

  it('refuses a body over 2 MiB and a side over 4,096 px with 413, keeping nothing', async () => {
    const h = await harness(db);
    const { sam } = await three(h);
    const big = Buffer.concat([jpeg(), Buffer.alloc(2 * 1024 * 1024)]);
    const over = await upload(h, sam, big);
    expect([over.statusCode, errorOf(over).code]).toEqual([413, 'photo_too_large']);
    expect(errorOf(await upload(h, sam, jpeg({ width: 4097, height: 100 }))).code).toBe(
      'photo_too_large',
    );
    expect((await upload(h, sam, jpeg({ width: 4096, height: 100 }))).statusCode).toBe(201);
    expect(await counts(db)).toEqual({ blobs: 1, photos: 1 });
  });

  it('asks for a client key, and refuses one that is not plain', async () => {
    const h = await harness(db);
    const { sam } = await three(h);
    expect(errorOf(await upload(h, sam, jpeg(), null)).code).toBe('invalid_request');
    expect(errorOf(await upload(h, sam, jpeg(), 'not a key!')).code).toBe('invalid_request');
  });

  it('holds a person to 30 uploads a day with 429 and Retry-After, and not anyone else', async () => {
    const h = await harness(db, busy);
    const { sam, bob } = await three(h);
    for (let count = 0; count < 30; count += 1) await uploaded(h, sam);
    const over = await upload(h, sam);
    expect(errorOf(over)).toMatchObject({
      code: 'limit_reached',
      message: PHOTO_MESSAGES.uploadLimit,
    });
    expect(Number(over.headers['retry-after'])).toBeGreaterThan(0);
    expect((await upload(h, bob)).statusCode).toBe(201);
    setClock(h, '2027-01-13T10:00:01Z');
    expect((await upload(h, sam)).statusCode).toBe(201);
  });

  it('counts the limit with the insert: parallel uploads past the 30th are refused, and a retry of the 30th answers it', async () => {
    const h = await harness(db, busy);
    const { sam } = await three(h);
    for (let count = 0; count < 29; count += 1) await uploaded(h, sam);
    const last = await upload(h, sam, jpeg(), 'the-thirtieth');
    expect(last.statusCode).toBe(201);
    const racing = await Promise.all(
      ['race-1', 'race-2', 'race-3'].map((key) => upload(h, sam, jpeg(), key)),
    );
    expect(racing.map((answer) => errorOf(answer).message)).toEqual(
      Array(3).fill(PHOTO_MESSAGES.uploadLimit),
    );
    const again = await upload(h, sam, jpeg(), 'the-thirtieth');
    expect([again.statusCode, again.json()]).toEqual([200, last.json()]);
    expect(await counts(db)).toEqual({ blobs: 30, photos: 30 });
  });

  it('lets only one of several uploads at once take the last place in the day', async () => {
    const h = await harness(db, busy);
    const { sam } = await three(h);
    for (let count = 0; count < 29; count += 1) await uploaded(h, sam);
    const racing = await Promise.all(
      ['a-1', 'a-2', 'a-3', 'a-4'].map((key) => upload(h, sam, jpeg(), key)),
    );
    expect(racing.map((answer) => answer.statusCode).sort()).toEqual([201, 429, 429, 429]);
    expect(await counts(db)).toEqual({ blobs: 30, photos: 30 });
  });

  it('asks for the photo wording: a person who agreed only to the one before gets 403 here and nowhere else', async () => {
    const h = await harness(db);
    const { sam } = await three(h);
    const old = await signedUp(h);
    const agreed = await h.request({
      method: 'POST',
      url: '/v1/consent',
      headers: old.headers,
      payload: { version: '2027-01' },
    });
    expect(agreed.statusCode).toBe(200);
    const me = await h.request({ method: 'GET', url: '/v1/me', headers: old.headers });
    expect(me.json()).toMatchObject({
      consent: { agreed: true, photos: false },
      capabilities: { chefPhotos: false },
    });
    expect(errorOf(await upload(h, old)).code).toBe('photos_consent_required');
    expect(
      (
        await h.request({
          method: 'PUT',
          url: '/v1/me/name',
          headers: old.headers,
          payload: { displayName: 'Old' },
        })
      ).statusCode,
    ).toBe(200);
    const photo = await uploaded(h, sam);
    expect(errorOf(await readPhoto(h, old, photo.id)).code).toBe('photo_not_found');
  });
});

describe('a photo line in the chat', () => {
  it('posts once, shows in the timeline, and lets each member read the picture', async () => {
    const h = await harness(db, busy);
    const { sam, bob } = await three(h);
    const photo = await uploaded(h, sam);
    const first = await postPhotoLine(h, sam, {
      photoId: photo.id,
      caption: '  Legs day  ',
      alt: 'A squat rack',
    });
    const again = await postPhotoLine(h, sam, { photoId: photo.id, caption: 'Legs day' });
    expect([first.statusCode, again.statusCode]).toEqual([201, 200]);
    const item = first.json<{ item: { id: string; type: string; data: unknown } }>().item;
    expect(again.json<{ item: { id: string } }>().item.id).toBe(item.id);
    expect(item).toMatchObject({
      type: 'photo',
      data: {
        caption: 'Legs day',
        photo: { id: photo.id, alt: 'A squat rack', width: 1600, height: 1200 },
      },
    });
    const seen = (await timeline(h, bob)).items.filter((each) => each.type === 'photo');
    expect(seen.map((each) => each.id)).toEqual([item.id]);
    expect((await readPhoto(h, bob, photo.id)).statusCode).toBe(200);
  });

  it("refuses someone else's photo, one already used, and an empty or bad body", async () => {
    const h = await harness(db, busy);
    const { sam, bob } = await three(h);
    const photo = await uploaded(h, sam);
    expect(errorOf(await postPhotoLine(h, bob, { photoId: photo.id })).code).toBe(
      'photo_not_found',
    );
    expect((await postPhotoLine(h, sam, { photoId: photo.id })).statusCode).toBe(201);
    expect((await checkIn(h, sam, SESSION)).statusCode).toBe(201);
    expect(errorOf(await putCheckInPhoto(h, sam, TODAY, { photoId: photo.id })).code).toBe(
      'photo_not_found',
    );
    for (const payload of [
      {},
      { photoId: 'nope' },
      { photoId: photo.id, caption: 'x'.repeat(501) },
      { photoId: photo.id, alt: 'a\nb' },
    ]) {
      expect(errorOf(await postPhotoLine(h, sam, payload)).code).toBe('invalid_request');
    }
  });

  it('keeps the picture from anyone outside the group, and from a member who blocked its person', async () => {
    const h = await harness(db, busy);
    const { sam, bob, ana } = await three(h);
    const photo = await uploaded(h, sam);
    expect((await postPhotoLine(h, sam, { photoId: photo.id })).statusCode).toBe(201);
    const stranger = await seasonGroup(h);
    expect(errorOf(await readPhoto(h, stranger.sam, photo.id)).code).toBe('photo_not_found');
    expect((await block(h, ana, await memberIdOf(h, sam))).statusCode).toBe(204);
    expect(errorOf(await readPhoto(h, ana, photo.id)).code).toBe('photo_not_found');
    expect((await timeline(h, ana)).items.some((each) => each.type === 'photo')).toBe(false);
    expect((await readPhoto(h, bob, photo.id)).statusCode).toBe(200);
  });

  it('is taken back with its picture when its person deletes it, and an unknown id is 404', async () => {
    const h = await harness(db, busy);
    const { sam, bob } = await three(h);
    const photo = await uploaded(h, sam);
    const line = (await postPhotoLine(h, sam, { photoId: photo.id })).json<{
      item: { id: string };
    }>().item;
    const before = await timeline(h, bob);
    expect(errorOf(await deletePhoto(h, bob, photo.id)).code).toBe('photo_not_found');
    expect((await deletePhoto(h, sam, photo.id)).statusCode).toBe(204);
    const poll = await timeline(h, bob, `?after=${encodeURIComponent(before.after ?? '')}`);
    expect(poll.gone).toContain(line.id);
    expect(await counts(db)).toEqual({ blobs: 0, photos: 0 });
    expect(errorOf(await readPhoto(h, sam, photo.id)).code).toBe('photo_not_found');
    expect(errorOf(await readPhoto(h, sam, 'not-an-id')).code).toBe('photo_not_found');
  });
});

describe('the picture on a check-in', () => {
  it('needs a check-in that day, then rides on its line, and one replaces the other', async () => {
    const h = await harness(db, busy);
    const { sam, bob } = await three(h);
    const first = await uploaded(h, sam);
    expect(errorOf(await putCheckInPhoto(h, sam, TODAY, { photoId: first.id })).code).toBe(
      'check_in_not_found',
    );
    expect((await checkIn(h, sam, SESSION)).statusCode).toBe(201);
    expect(
      (await putCheckInPhoto(h, sam, TODAY, { photoId: first.id, alt: 'Finish line' })).statusCode,
    ).toBe(200);
    const line = (await timeline(h, bob)).items.find((each) => each.type === 'check_in');
    expect(line?.data).toMatchObject({ photo: { id: first.id, alt: 'Finish line' } });
    const second = await uploaded(h, sam);
    expect((await putCheckInPhoto(h, sam, TODAY, { photoId: second.id })).statusCode).toBe(200);
    expect(await counts(db)).toEqual({ blobs: 1, photos: 1 });
    expect((await readPhoto(h, bob, second.id)).statusCode).toBe(200);
  });

  it('shows the picture only while its person shares check-ins, and goes with the check-in', async () => {
    const h = await harness(db, busy);
    const { sam, bob } = await three(h);
    expect((await checkIn(h, sam, SESSION)).statusCode).toBe(201);
    const photo = await uploaded(h, sam);
    expect((await putCheckInPhoto(h, sam, TODAY, { photoId: photo.id })).statusCode).toBe(200);
    expect(
      (await putSharing(h, sam, { checkIns: false, dryDays: true, tellOnCheckIn: false }))
        .statusCode,
    ).toBe(200);
    expect(errorOf(await readPhoto(h, bob, photo.id)).code).toBe('photo_not_found');
    expect((await readPhoto(h, sam, photo.id)).statusCode).toBe(200);
    expect(
      (await h.request({ method: 'DELETE', url: `/v1/check-ins/${TODAY}`, headers: sam.headers }))
        .statusCode,
    ).toBe(204);
    expect(await counts(db)).toEqual({ blobs: 0, photos: 0 });
  });

  it('keeps the picture when the phone reads the session that was typed by hand, and takes it off on DELETE', async () => {
    const h = await harness(db, busy);
    const { sam } = await three(h);
    expect((await checkIn(h, sam, SESSION)).statusCode).toBe(201);
    const photo = await uploaded(h, sam);
    expect((await putCheckInPhoto(h, sam, TODAY, { photoId: photo.id })).statusCode).toBe(200);
    expect((await checkIn(h, sam, { ...SESSION, source: 'health' })).statusCode).toBe(200);
    const line = (await timeline(h, sam)).items.find((each) => each.type === 'check_in');
    expect(line?.data).toMatchObject({ source: 'health', photo: { id: photo.id } });
    expect((await deleteCheckInPhoto(h, sam, TODAY)).statusCode).toBe(204);
    const after = (await timeline(h, sam)).items.find((each) => each.type === 'check_in');
    expect(after?.data).toMatchObject({ photo: null });
    expect(await counts(db)).toEqual({ blobs: 0, photos: 0 });
  });

  it('is in the person’s own Today while today’s check-in has it, and in nobody else’s', async () => {
    const h = await harness(db, busy);
    const { sam, bob } = await three(h);
    const pictureToday = async (who: typeof sam): Promise<unknown> =>
      (await h.request({ method: 'GET', url: '/v1/today', headers: who.headers })).json<{
        checkInPhoto: unknown;
      }>().checkInPhoto;
    expect((await checkIn(h, sam, SESSION)).statusCode).toBe(201);
    expect(await pictureToday(sam)).toBeNull();
    const photo = await uploaded(h, sam);
    const put = { photoId: photo.id, alt: 'Finish line' };
    expect((await putCheckInPhoto(h, sam, TODAY, put)).statusCode).toBe(200);
    expect(await pictureToday(sam)).toEqual({ id: photo.id, alt: 'Finish line', width: 1600, height: 1200 });
    expect(await pictureToday(bob)).toBeNull();
    await h.request({ method: 'DELETE', url: `/v1/check-ins/${TODAY}`, headers: sam.headers });
    expect((await checkIn(h, sam, SESSION)).statusCode).toBe(201);
    expect(await pictureToday(sam)).toBeNull();
  });
});
