// R09 as a test that keeps running in CI: a photo never leaves the phone with its location. The
// whole product tree, comments removed, is scanned for every way a photo or a file could be got,
// redrawn or sent; each file found is in settings/upload-audit.ts's explicit list with exactly its
// markers, so an upload path fails with its path until it is listed. Fourteen's one upload is a
// photo (US-209): got in src/photos/picker.ts only, redrawn as a new JPEG and read back in
// src/photos/prepare.ts only, and sent as those bytes by src/photos/api.ts, which takes nothing but
// a PreparedPhoto. No file builds a multipart body or a file upload. (b) holds the one way through;
// src/photos/__tests__/pipeline.test.ts runs it with the redraw and the client faked: every photo
// sent is the redraw's new bytes, a small one too, and the upload carries nothing else.

import { describe, expect, it } from 'vitest';

import { UPLOAD_PATHS } from './settings/upload-audit';
import { stripComments, codeOf } from './support/code';
import { productFiles, readRepoFile } from './support/tree';
import { MARKER_HINT, UPLOAD_MARKERS, markersIn } from './support/uploads';

/** The whole product tree is read: longer than the default limit on a busy machine. */
const WHOLE_TREE_MS = 30_000;

// ── (a) the scan ─────────────────────────────────────────────────────────────────────────────

const products = productFiles();
const found = products
  .filter((file) => MARKER_HINT.test(readRepoFile(file)))
  .map((file) => ({ file, markers: markersIn(codeOf(file)) }))
  .filter((hit) => hit.markers.length > 0);
const listed = new Map(UPLOAD_PATHS.map((entry) => [entry.file, entry.markers]));
const NOWHERE = [
  'builds-multipart',
  'attachments-route',
  'attachments-call',
  'post-attachment',
  'send-attachment',
  'camera-capture',
  'file-system-upload',
  'profile-image',
];
const holders = (id: string) =>
  UPLOAD_PATHS.filter((entry) => entry.markers.includes(id)).map((entry) => entry.file);

describe('(a) every file on a photo’s way out is in the explicit list', () => {
  it('scans the whole product tree', () => {
    expect(products.length).toBeGreaterThan(100);
    expect(products).toContain('src/api/client.ts');
  });

  it('finds no product file the list does not name, or with a marker it is not given', () => {
    const unlisted = found
      .filter(({ file, markers }) => listed.get(file)?.join() !== markers.join())
      .map(
        ({ file, markers }) =>
          `${file}: ${markers.join(', ')} (listed: ${listed.get(file)?.join(', ') ?? 'no'})`,
      );
    expect(unlisted).toEqual([]);
  });

  it('lists no file that is gone or no longer shows its markers (no stale entry)', () => {
    const shown = new Map(found.map((hit) => [hit.file, hit.markers.join()]));
    const stale = UPLOAD_PATHS.filter((entry) => shown.get(entry.file) !== entry.markers.join());
    expect(stale.map((entry) => entry.file)).toEqual([]);
  });

  it('gives each listed file a reason and only known markers, in marker order', () => {
    const ids = UPLOAD_MARKERS.map((marker) => marker.id);
    UPLOAD_PATHS.forEach((entry) => {
      expect(entry.reason.length, entry.file).toBeGreaterThan(20);
      expect(entry.markers, entry.file).toEqual(ids.filter((id) => entry.markers.includes(id)));
    });
  });

  it('gets a photo in picker.ts only, and redraws it and reads the new bytes in prepare.ts only', () => {
    expect(holders('image-source')).toEqual(['src/photos/picker.ts']);
    expect(holders('image-manipulator')).toEqual(['src/photos/prepare.ts']);
    expect(holders('base64-read')).toEqual(['src/photos/prepare.ts']);
  });

  it('builds no multipart body and no file upload: only the client passes a FormData through', () => {
    NOWHERE.forEach((id) => expect(holders(id), id).toEqual([]));
    expect(holders('form-data')).toEqual(['src/api/client.ts', 'src/api/transport-types.ts']);
  });
});

// ── (b) the one way through ─────────────────────────────────────────────────────────────────

describe('(b) a photo is sent only as prepare.ts redrew it', () => {
  const code = (file: string) => codeOf(file);

  it('the upload takes a PreparedPhoto and sends its bytes as a JPEG, nothing else', () => {
    const api = code('src/photos/api.ts');
    expect(api).toMatch(
      /export function uploadPhoto\(\s*client: ApiClient,\s*photo: PreparedPhoto,/,
    );
    expect(api).toContain("body: { kind: 'bytes', bytes: photo.bytes, contentType: JPEG_TYPE }");
  });

  it(
    'only prepare.ts makes a PreparedPhoto, and it redraws every photo, a small one too',
    () => {
      const makers = products.filter((file) => /\bas PreparedPhoto\b/.test(codeOf(file)));
      expect(makers).toEqual(['src/photos/prepare.ts']);
      const prepare = code('src/photos/prepare.ts');
      expect(prepare).toContain('ImageManipulator.manipulate(picked.uri)');
      expect(prepare).toContain('format: SaveFormat.JPEG');
    },
    WHOLE_TREE_MS,
  );

  it('the picker hands back no EXIF and no base64 of the photo as picked', () => {
    const picker = code('src/photos/picker.ts');
    expect(picker).toContain('exif: false');
    expect(picker).not.toMatch(/\bbase64\b/);
  });

  it(
    'only the pipeline test and the photos module import the picker or the redraw',
    () => {
      const importers = products.filter((file) =>
        /from '\.\/(?:picker|prepare)'|from '\.\.\/photos\/(?:picker|prepare)'/.test(codeOf(file)),
      );
      importers.forEach((file) => expect(file.startsWith('src/photos/'), file).toBe(true));
    },
    WHOLE_TREE_MS,
  );
});

describe('the markers', () => {
  it.each([
    ['builds-multipart', 'const body = new FormData();'],
    ['form-data', 'if (body instanceof FormData) return body;'],
    ['attachments-route', "attachments: { method: 'POST', path: '/api/attachments' },"],
    ['attachments-call', 'await client.request(CHAT_ROUTES.attachments, { body });'],
    ['post-attachment', 'return postAttachment(client, picked);'],
    ['send-attachment', "import { sendAttachment } from './upload';"],
    ['image-source', "import * as ImagePicker from 'expo-image-picker';"],
    ['image-source', "const camera = await import('expo-camera');"],
    ['image-source', "export { launchCameraAsync } from 'expo-image-picker';"],
    ['image-manipulator', "import { ImageManipulator } from 'expo-image-manipulator';"],
    ['camera-capture', 'const photo = await camera.current?.takePictureAsync();'],
    ['file-system-upload', 'await FileSystem.uploadAsync(url, uri, options);'],
    ['base64-read', 'const text = await new File(uri).base64();'],
    ['base64-read', "launchImageLibraryAsync({ mediaTypes: ['images'], base64: true });"],
    ['base64-read', 'await readAsStringAsync(uri, { encoding: EncodingType.Base64 });'],
    ['profile-image', 'await user.setProfileImage({ file });'],
  ])('%s matches `%s`, and the raw-text hint lets the file through', (id, sample) => {
    expect(markersIn(stripComments('sample.ts', sample))).toContain(id);
    expect(MARKER_HINT.test(sample)).toBe(true);
  });

  it('skips a type-only import of a picker (its types are no way to get a photo)', () => {
    const code = stripComments(
      'picked.ts',
      "import type { ImagePickerAsset } from 'expo-image-picker';",
    );
    expect(markersIn(code)).toEqual([]);
  });

  it('reads code, not comments: a comment naming the route or FormData is no marker', () => {
    const text = [
      '// POST /api/attachments, multipart: the client passes FormData through untouched',
      '/** sendAttachment re-encodes first; postAttachment does not. */',
      "export const note = 'see the composer';",
    ].join('\n');
    expect(markersIn(stripComments('note.ts', text))).toEqual([]);
  });
});
