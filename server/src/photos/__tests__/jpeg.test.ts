// The server's read of an upload (photos/jpeg.ts): a JPEG decided from its own bytes, its size from
// its frame header, and the file kept with every metadata segment out, a GPS position above all.

import { describe, expect, it } from 'vitest';

import { looksLikeJpeg, readJpeg } from '../jpeg.js';
import {
  bareJpeg,
  holdsMarker,
  jpeg,
  PNG,
  progressiveJpeg,
  twoFrames,
  withExtensions,
} from './support/jpegs.js';

describe('readJpeg', () => {
  it('reads a JPEG and its size from the frame header', () => {
    const read = readJpeg(jpeg({ width: 1600, height: 1200 }));
    expect(read).toMatchObject({ kind: 'jpeg', width: 1600, height: 1200 });
  });

  it('drops every APPn segment and comment: Exif with GPS, XMP, IPTC, JFIF', () => {
    const source = jpeg();
    expect(source.includes(Buffer.from('Exif'))).toBe(true);
    const read = readJpeg(source);
    if (read.kind !== 'jpeg') throw new Error('not read');
    for (const marker of [0xe0, 0xe1, 0xed, 0xfe])
      expect(holdsMarker(read.bytes, marker)).toBe(false);
    for (const words of ['Exif', 'GPS', 'xmpmeta', 'Photoshop', 'Rua das Flores', 'JFIF']) {
      expect(read.bytes.includes(Buffer.from(words))).toBe(false);
    }
    // the GPS IFD's tag (0x8825, little-endian) is gone with its segment
    expect(read.bytes.includes(Buffer.from([0x25, 0x88]))).toBe(false);
  });

  it('keeps exactly the picture: the tables, the frame and the scan with its stuffed bytes and restarts', () => {
    const read = readJpeg(jpeg());
    if (read.kind !== 'jpeg') throw new Error('not read');
    expect(read.bytes.equals(bareJpeg())).toBe(true);
  });

  it('decides from the bytes alone: a PNG, text and an empty body are not a JPEG', () => {
    expect(readJpeg(PNG)).toEqual({ kind: 'not_jpeg' });
    expect(readJpeg(Buffer.from('{"photo":true}'))).toEqual({ kind: 'not_jpeg' });
    expect(readJpeg(Buffer.alloc(0))).toEqual({ kind: 'not_jpeg' });
    expect(looksLikeJpeg(jpeg())).toBe(true);
  });

  it('refuses a JPEG it cannot read: cut short, no frame, a length past the end', () => {
    expect(readJpeg(jpeg({ end: false }))).toEqual({ kind: 'unreadable' });
    expect(readJpeg(jpeg().subarray(0, 40))).toEqual({ kind: 'unreadable' });
    expect(readJpeg(Buffer.from([0xff, 0xd8, 0xff, 0xd9]))).toEqual({ kind: 'unreadable' });
    expect(readJpeg(Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff, 0x00]))).toEqual({
      kind: 'unreadable',
    });
  });

  it('refuses a second frame: a 1x1 picture cannot hide a 65,535 x 65,535 one behind it', () => {
    expect(readJpeg(twoFrames())).toEqual({ kind: 'unreadable' });
  });

  it('reads a progressive picture: one frame, several scans, a table between them', () => {
    const read = readJpeg(progressiveJpeg(800, 600));
    expect(read).toMatchObject({ kind: 'jpeg', width: 800, height: 600 });
    if (read.kind !== 'jpeg') throw new Error('not read');
    expect(read.bytes.equals(progressiveJpeg(800, 600))).toBe(true);
  });

  it('drops the JPGn extension segments, F0 to FD', () => {
    const read = readJpeg(withExtensions());
    if (read.kind !== 'jpeg') throw new Error('not read');
    expect(read.bytes.equals(bareJpeg())).toBe(true);
    expect(read.bytes.includes(Buffer.from('MARK-EXT'))).toBe(false);
  });

  it('reads a size over the limit as it is, for the route to refuse', () => {
    expect(readJpeg(jpeg({ width: 5000, height: 10 }))).toMatchObject({
      kind: 'jpeg',
      width: 5000,
      height: 10,
    });
  });
});
