// R09 for photos (US-209), with the native modules faked: whatever a picker hands over, prepare.ts
// draws it afresh as a new JPEG (a small photo too: the redraw, not the resize, drops the
// metadata), at most 1,600 px on its long side, and only the redraw's new bytes reach the upload,
// which sends them as they are, with the one Idempotency-Key, and nothing else. The picker asks for
// no EXIF. src/release/__tests__/upload-audit.test.ts holds these two files as the only way out.

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeTransport, jsonReply, SERVER } from '../../api/__tests__/fake-transport';
import { createApiClient } from '../../api/client';

const native = vi.hoisted(() => ({
  log: [] as string[],
  saved: [] as unknown[],
  /** The redraw's output: a JPEG's first bytes, as base64. */
  out: Buffer.from([0xff, 0xd8, 0xff, 0xdb, 0x00, 0x43, 0x00, 0x01]).toString('base64'),
  picker: [] as unknown[],
  deleted: [] as string[],
  /** Files the fake file system has; a delete of one not there is not asked. */
  files: new Set<string>(),
  failDelete: false,
  failDraw: false,
}));

vi.mock('expo-file-system', () => ({
  Paths: { cache: { uri: 'file:///cache/' } },
  File: class {
    constructor(readonly uri: string) {}
    get exists() {
      return native.files.has(this.uri);
    }
    delete() {
      if (native.failDelete) throw new Error('locked');
      native.files.delete(this.uri);
      native.deleted.push(this.uri);
    }
  },
}));

vi.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg', PNG: 'png', WEBP: 'webp' },
  ImageManipulator: {
    manipulate: (uri: string) => {
      native.log.push(`draw ${uri}`);
      if (native.failDraw) throw new Error('cannot draw');
      const context = {
        resize: (size: object) => {
          native.log.push(`resize ${JSON.stringify(size)}`);
          return context;
        },
        renderAsync: async () => ({
          saveAsync: async (options: { format: string; compress: number; base64: boolean }) => {
            native.saved.push(options);
            native.files.add('file:///cache/ImageManipulator/new.jpg');
            return {
              uri: 'file:///cache/ImageManipulator/new.jpg',
              width: 1600,
              height: 1200,
              base64: native.out,
            };
          },
          release: () => native.log.push('release image'),
        }),
        release: () => native.log.push('release context'),
      };
      return context;
    },
  },
}));

vi.mock('expo-image-picker', () => ({
  launchCameraAsync: async (options: unknown) => {
    native.picker.push(['camera', options]);
    return {
      canceled: false,
      assets: [{ uri: 'file:///cache/ImagePicker/cam.jpg', width: 4032, height: 3024 }],
    };
  },
  launchImageLibraryAsync: async (options: unknown) => {
    native.picker.push(['library', options]);
    return { canceled: true, assets: null };
  },
  requestCameraPermissionsAsync: async () => ({ granted: native.picker.length >= 0 }),
}));

const { preparePhoto, PhotoUnreadableError } = await import('../prepare');
const { pickPhoto } = await import('../picker');
const { uploadPhoto } = await import('../api');
const files = await import('../files');

beforeEach(() => {
  native.log = [];
  native.saved = [];
  native.picker = [];
  native.out = Buffer.from([0xff, 0xd8, 0xff, 0xdb, 0x00, 0x43, 0x00, 0x01]).toString('base64');
  native.deleted = [];
  native.files = new Set(['file:///cache/ImagePicker/cam.jpg']);
  native.failDelete = false;
  native.failDraw = false;
  files.dropAllPreviews();
  native.deleted = [];
});

const CAMERA = { uri: 'file:///cache/ImagePicker/cam.jpg', width: 4032, height: 3024 };
const PREVIEW = 'file:///cache/ImageManipulator/new.jpg';

describe('the files a photo leaves in the cache', () => {
  it('deletes the picked file once redrawn, and holds the redraw as the preview', async () => {
    const photo = await preparePhoto(CAMERA);
    expect(native.deleted).toEqual([CAMERA.uri]);
    expect(files.heldPreviews()).toEqual([photo.previewUri]);
    files.dropPreview(photo.previewUri);
    expect(native.deleted).toEqual([CAMERA.uri, PREVIEW]);
    expect(files.heldPreviews()).toEqual([]);
  });

  it('deletes the picked file when the redraw fails, and the redraw when it is no JPEG', async () => {
    native.failDraw = true;
    await expect(preparePhoto(CAMERA)).rejects.toBeInstanceOf(PhotoUnreadableError);
    expect(native.deleted).toEqual([CAMERA.uri]);
    native.failDraw = false;
    native.files.add(CAMERA.uri);
    native.out = Buffer.from('not a jpeg').toString('base64');
    await expect(preparePhoto(CAMERA)).rejects.toBeInstanceOf(PhotoUnreadableError);
    expect(native.deleted).toEqual([CAMERA.uri, CAMERA.uri, PREVIEW]);
    expect(files.heldPreviews()).toEqual([]);
  });

  it('never deletes a file outside the app’s cache, and a failed delete stops nothing', async () => {
    native.files.add('file:///photos/IMG_1.jpg');
    await preparePhoto({ uri: 'file:///photos/IMG_1.jpg', width: 10, height: 10 });
    expect(native.deleted).toEqual([]);
    native.failDelete = true;
    const photo = await preparePhoto(CAMERA);
    expect(photo.previewUri).toBe(PREVIEW);
    expect(() => files.dropPreview(PREVIEW)).not.toThrow();
  });

  it('lets every preview still held go when the session ends', async () => {
    await preparePhoto(CAMERA);
    files.dropAllPreviews();
    expect(native.deleted).toEqual([CAMERA.uri, PREVIEW]);
    expect(files.heldPreviews()).toEqual([]);
  });
});

describe('prepare: every photo is drawn afresh', () => {
  it('resizes a big photo to 1,600 on its long side and saves a new JPEG at 0.8, from base64', async () => {
    const photo = await preparePhoto({
      uri: 'file:///picked/IMG_0042.HEIC',
      width: 3024,
      height: 4032,
    });
    expect(native.log).toEqual([
      'draw file:///picked/IMG_0042.HEIC',
      'resize {"height":1600}',
      'release image',
      'release context',
    ]);
    expect(native.saved).toEqual([{ format: 'jpeg', compress: 0.8, base64: true }]);
    expect([...photo.bytes]).toEqual([0xff, 0xd8, 0xff, 0xdb, 0x00, 0x43, 0x00, 0x01]);
    expect(photo.previewUri).toBe('file:///cache/ImageManipulator/new.jpg');
  });

  it('redraws a small photo too (no resize, still a new JPEG): nothing goes as it came', async () => {
    await preparePhoto({ uri: 'file:///picked/small.jpg', width: 800, height: 600 });
    expect(native.log).toEqual([
      'draw file:///picked/small.jpg',
      'release image',
      'release context',
    ]);
    expect(native.saved).toHaveLength(1);
  });

  it('refuses a redraw that is not a JPEG', async () => {
    native.out = Buffer.from('not a jpeg').toString('base64');
    await expect(
      preparePhoto({ uri: 'file:///x.jpg', width: 10, height: 10 }),
    ).rejects.toBeInstanceOf(PhotoUnreadableError);
  });
});

describe('pick: no metadata asked for', () => {
  it('the camera asks first, then takes one photo with exif off and no editing', async () => {
    const outcome = await pickPhoto('camera');
    expect(outcome).toEqual({
      kind: 'picked',
      photo: { uri: 'file:///cache/ImagePicker/cam.jpg', width: 4032, height: 3024 },
    });
    expect(native.picker).toEqual([
      [
        'camera',
        {
          mediaTypes: 'images',
          allowsEditing: false,
          allowsMultipleSelection: false,
          exif: false,
          quality: 1,
        },
      ],
    ]);
  });

  it('a cancelled pick is cancelled', async () => {
    expect(await pickPhoto('library')).toEqual({ kind: 'cancelled' });
  });
});

describe('upload: the redraw’s bytes and nothing else', () => {
  it('sends the bytes as image/jpeg with the Idempotency-Key, and the same key on a retry', async () => {
    const transport = fakeTransport(() =>
      jsonReply(201, { photo: { id: 'p-1', width: 1600, height: 1200 } }),
    );
    const client = createApiClient({ server: SERVER, getToken: async () => 'token', transport });
    const photo = await preparePhoto({ uri: 'file:///picked/a.jpg', width: 4000, height: 3000 });
    const key = '0b5e1c2a-6f0e-4c8e-9a1d-2f3e4d5c6b7a';
    expect(await uploadPhoto(client, photo, key)).toEqual({ id: 'p-1', width: 1600, height: 1200 });
    await uploadPhoto(client, photo, key);
    const [first, second] = transport.calls;
    expect(first?.method).toBe('POST');
    expect(new URL(first?.url ?? '').pathname).toBe('/v1/photos');
    expect(first?.body).toBe(photo.bytes);
    expect(first?.headers['Content-Type']).toBe('image/jpeg');
    expect(first?.headers['Idempotency-Key']).toBe(key);
    expect(second?.headers['Idempotency-Key']).toBe(key);
    const names = Object.keys(first?.headers ?? {}).sort();
    expect(names).toEqual(['Authorization', 'Content-Type', 'Idempotency-Key'].sort());
  });
});
