// A photo as prepare.ts hands it on, for the tests that send one: a few JPEG bytes and a size. Only
// prepare.ts makes one in the app; a test that needs one without the redraw makes it here.

import type { PreparedPhoto } from '../prepare';

/** The first bytes of a JPEG (SOI and an APP0 marker), then a few of picture. */
export const JPEG_BYTES = Object.freeze([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46,
]);

export function preparedForTest(width = 1_600, height = 1_200): PreparedPhoto {
  return {
    bytes: new Uint8Array(JPEG_BYTES),
    width,
    height,
    previewUri: 'file:///cache/ImageManipulator/redrawn.jpg',
  } as unknown as PreparedPhoto;
}
