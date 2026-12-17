// A picture is what its bytes say, or it is not kept.

import { describe, expect, it } from 'vitest';

import { PICTURE_MAX_BYTES, pictureOf } from '../picture.js';
import { jpeg, png } from './pictures.js';

describe('pictureOf', () => {
  it('reads a PNG and a JPEG, with their size', () => {
    expect(pictureOf(png(40, 30), 'image/png')).toEqual({ type: 'image/png', width: 40, height: 30 });
    expect(pictureOf(jpeg(400, 300), 'image/jpeg; charset=binary')).toEqual({ type: 'image/jpeg', width: 400, height: 300 });
  });

  it('refuses a type the bytes are not', () => {
    expect(pictureOf(png(40, 30), 'image/jpeg')).toBeNull();
    expect(pictureOf(jpeg(40, 30), 'image/png')).toBeNull();
    expect(pictureOf(png(40, 30), 'text/html')).toBeNull();
    expect(pictureOf(png(40, 30), '')).toBeNull();
  });

  it('refuses what is no picture, or not a whole one', () => {
    const whole = png(40, 30);
    const changed = Buffer.from(whole);
    changed[60] = (changed[60] ?? 0) ^ 0xff;
    for (const bytes of [
      Buffer.from('<svg onload="x()"/>'),
      Buffer.from('<html></html>'),
      whole.subarray(0, whole.length - 5),
      whole.subarray(0, 8),
      changed,
      png(40, 30, 128, Buffer.from('<script>')),
      Buffer.alloc(0),
    ]) {
      expect(pictureOf(bytes, 'image/png')).toBeNull();
      expect(pictureOf(bytes, 'image/jpeg')).toBeNull();
    }
  });

  it('refuses one too large in pixels or in bytes', () => {
    expect(pictureOf(png(801, 10), 'image/png')).toBeNull();
    expect(pictureOf(jpeg(400, 801), 'image/jpeg')).toBeNull();
    expect(pictureOf(Buffer.concat([jpeg(40, 30), Buffer.alloc(PICTURE_MAX_BYTES)]), 'image/jpeg')).toBeNull();
  });
});
