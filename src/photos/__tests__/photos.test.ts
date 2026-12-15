// The photo module's pure parts (US-209): the size a photo is sent at, base64 both ways, what
// VoiceOver reads, a draft that uploads once, the words of a refusal, the cache held in memory,
// adding a photo (consent first, then pick and redraw), and the schemas reading new and old answers.

import { describe, expect, it, vi } from 'vitest';

import { ApiError } from '../../api/errors';
import { addPhoto, needsPhotoConsent, type AddPorts } from '../add-photo';
import { bytesOfText, jpegDataUri, looksLikeJpeg } from '../base64';
import { newDraft, photoOf, photoRefusalWords, uploadedDraft, withAlt } from '../draft';
import { altOf, photoLabel } from '../labels';
import { forgetDayPhotos, sessionDayPhotos } from '../check-in-photos';
import { createPhotoCache, forgetSessionPhotos, sessionPhotos } from '../photo-cache';
import { PhotoRefSchema, UploadedSchema } from '../schemas';
import { heightAt, LONG_SIDE_MOST, resizeFor } from '../size';
import { PHOTO_COPY } from '../strings';
import { JPEG_BYTES, preparedForTest } from './prepared';

describe('size', () => {
  it('brings the long side down to 1,600, keeping the shape', () => {
    expect(resizeFor({ width: 4032, height: 3024 })).toEqual({ width: LONG_SIDE_MOST });
    expect(resizeFor({ width: 3024, height: 4032 })).toEqual({ height: LONG_SIDE_MOST });
    expect(resizeFor({ width: 1600, height: 900 })).toBeNull();
    expect(resizeFor({ width: 640, height: 480 })).toBeNull();
  });

  it('draws at a width with its shape, square when the shape is unknown', () => {
    expect(heightAt(200, { width: 1600, height: 1200 })).toBe(150);
    expect(heightAt(200, { width: 0, height: 0 })).toBe(200);
  });
});

describe('base64', () => {
  it('turns base64 into bytes and bytes into a JPEG data address', () => {
    const bytes = new Uint8Array(JPEG_BYTES);
    const uri = jpegDataUri(bytes);
    expect(uri.startsWith('data:image/jpeg;base64,')).toBe(true);
    expect([...bytesOfText(uri.slice('data:image/jpeg;base64,'.length))]).toEqual(JPEG_BYTES);
  });

  it('knows a JPEG by its first bytes', () => {
    expect(looksLikeJpeg(new Uint8Array(JPEG_BYTES))).toBe(true);
    expect(looksLikeJpeg(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe(false);
  });
});

describe('labels', () => {
  it('reads the person’s own words first, else whose photo it is', () => {
    expect(photoLabel('  Porridge with berries ', { name: 'Sam', you: false })).toBe(
      'Porridge with berries',
    );
    expect(photoLabel(null, { name: 'Sam', you: false })).toBe('Photo from Sam');
    expect(photoLabel('', { name: null, you: true })).toBe('Your photo');
    expect(photoLabel(undefined, { name: null, you: false })).toBe('A photo');
  });

  it('sends no words as null', () => {
    expect(altOf('   ')).toBeNull();
    expect(altOf(' A run ')).toBe('A run');
  });
});

describe('a draft uploads once', () => {
  it('keeps the server photo, so a second try never uploads again, with the one key', async () => {
    const upload = vi.fn(async () => ({ id: 'p-1', width: 1600, height: 1200 }));
    const draft = withAlt(newDraft(preparedForTest(), 'key-1'), ' After the run ');
    const first = await uploadedDraft(draft, upload);
    const second = await uploadedDraft(first, upload);
    expect(upload).toHaveBeenCalledTimes(1);
    expect(upload).toHaveBeenCalledWith(draft.photo, 'key-1');
    expect(second).toBe(first);
    expect(photoOf(second)).toEqual({ photoId: 'p-1', alt: 'After the run' });
  });

  it('refuses to name a photo before its upload', () => {
    expect(() => photoOf(newDraft(preparedForTest(), 'k'))).toThrow();
  });

  it('says a refused photo in plain words', () => {
    const refused = (status: number, code: string) =>
      new ApiError(status === 429 ? 'limit' : 'conflict', { status, code });
    expect(photoRefusalWords(refused(413, 'photo_too_large'))).toBe(PHOTO_COPY.tooLarge);
    expect(photoRefusalWords(refused(415, 'photo_not_supported'))).toBe(PHOTO_COPY.notSupported);
    expect(photoRefusalWords(refused(422, 'picture_refused'))).toBe(
      'Chef couldn’t use that picture. Try another, or ask in words.',
    );
    expect(photoRefusalWords(refused(429, 'limit_reached'))).toBe(PHOTO_COPY.limit);
  });
});

describe('the photo cache (memory only)', () => {
  it('reads a photo once for every caller at once, and holds it', async () => {
    const cache = createPhotoCache(2);
    const read = vi.fn(async () => new Uint8Array(JPEG_BYTES));
    const [a, b] = await Promise.all([cache.uriOf('p-1', read), cache.uriOf('p-1', read)]);
    expect(a).toBe(b);
    expect(read).toHaveBeenCalledTimes(1);
    expect(cache.held('p-1')).toBe(a);
  });

  it('lets the least recently drawn go past its size, and forgets a deleted one', async () => {
    const cache = createPhotoCache(2);
    const read = async () => new Uint8Array(JPEG_BYTES);
    await cache.uriOf('p-1', read);
    await cache.uriOf('p-2', read);
    await cache.uriOf('p-1', read);
    await cache.uriOf('p-3', read);
    expect(cache.held('p-2')).toBeUndefined();
    expect(cache.held('p-1')).toBeDefined();
    cache.forget('p-1');
    expect(cache.held('p-1')).toBeUndefined();
  });

  it('lets every photo go when the person is no longer in the group, and a read in flight never puts one back', async () => {
    const before = sessionPhotos();
    await before.uriOf('p-1', async () => new Uint8Array(JPEG_BYTES));
    let finish: (bytes: Uint8Array) => void = () => undefined;
    const reading = before.uriOf('p-2', () => new Promise((resolve) => (finish = resolve)));
    forgetSessionPhotos();
    finish(new Uint8Array(JPEG_BYTES));
    await reading;
    const after = sessionPhotos();
    expect(after).not.toBe(before);
    expect(after.held('p-1')).toBeUndefined();
    expect(after.held('p-2')).toBeUndefined();
  });

  it('lets the day’s check-in photos go with the group too', () => {
    const before = sessionDayPhotos();
    before.update(() => ({ '2027-01-12': { id: 'p-1', alt: null, width: 10, height: 10 } }));
    forgetDayPhotos();
    expect(sessionDayPhotos().get()).toEqual({});
    before.update((photos) => ({
      ...photos,
      '2027-01-13': { id: 'p-2', alt: null, width: 1, height: 1 },
    }));
    expect(sessionDayPhotos().get()).toEqual({});
  });
});

describe('adding a photo', () => {
  const PICKED = { uri: 'file:///picked.jpg', width: 4000, height: 3000 };
  const ports = (over: Partial<AddPorts> = {}): AddPorts => ({
    pick: async () => ({ kind: 'picked', photo: PICKED }),
    prepare: async () => preparedForTest(),
    newKey: () => 'key-1',
    ...over,
  });

  it('asks a person who agreed before photos, and nobody who agreed to them', () => {
    expect(
      needsPhotoConsent({
        consent: { agreed: true, version: '2027-01', current: '2027-02', photos: false },
      }),
    ).toBe(true);
    expect(
      needsPhotoConsent({
        consent: { agreed: true, version: '2027-02', current: '2027-02', photos: true },
      }),
    ).toBe(false);
  });

  it('hands on the redrawn photo as a draft with its key, never the photo picked', async () => {
    const prepare = vi.fn(async () => preparedForTest());
    const outcome = await addPhoto('library', ports({ prepare }));
    expect(prepare).toHaveBeenCalledWith(PICKED);
    expect(outcome).toMatchObject({
      kind: 'draft',
      draft: { key: 'key-1', alt: '', uploaded: null },
    });
  });

  it('says why when the camera is refused or the photo cannot be redrawn', async () => {
    expect(await addPhoto('camera', ports({ pick: async () => ({ kind: 'denied' }) }))).toEqual({
      kind: 'problem',
      words: PHOTO_COPY.cameraDenied,
    });
    const broken = ports({ prepare: () => Promise.reject(new Error('no')) });
    expect(await addPhoto('library', broken)).toEqual({
      kind: 'problem',
      words: PHOTO_COPY.unreadable,
    });
    expect(await addPhoto('library', ports({ pick: async () => ({ kind: 'cancelled' }) }))).toEqual(
      {
        kind: 'cancelled',
      },
    );
  });
});

describe('the schemas', () => {
  it('read a photo, and words that cannot be read as none', () => {
    expect(PhotoRefSchema.parse({ id: 'p-1', alt: 7, width: 1600, height: 1200 })).toEqual({
      id: 'p-1',
      alt: null,
      width: 1600,
      height: 1200,
    });
    expect(PhotoRefSchema.safeParse({ id: 'p-1', alt: null, width: 9000, height: 1 }).success).toBe(
      false,
    );
  });

  it('read an upload’s answer, 201 or 200 alike', () => {
    expect(UploadedSchema.parse({ photo: { id: 'p-1', width: 1600, height: 1200 } }).photo.id).toBe(
      'p-1',
    );
  });
});
