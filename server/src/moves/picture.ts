// A picture as wger sent it, read from its own bytes before it is kept: a JPEG (photos/jpeg.ts walks
// it) or a PNG, whole, of a sane size, and the type its header said it was. Anything else is not a
// picture Fourteen keeps. The bytes are kept as they came: the licence is for the picture unchanged.
// Pure: no I/O.

import { crc32 } from 'node:zlib';

import { readJpeg } from '../photos/jpeg.js';

export type PictureType = 'image/jpeg' | 'image/png';
export type ReadPicture = Readonly<{ type: PictureType; width: number; height: number }>;

/** The most a kept picture weighs: wger's 400-pixel copies are far under it. */
export const PICTURE_MAX_BYTES = 1_048_576;
/** The longest side kept, in pixels: twice the copy asked for. */
export const PICTURE_MAX_SIDE = 800;

const PNG_START = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const IHDR_BYTES = 13;
/** A chunk's length, name and checksum. */
const CHUNK_FRAME = 12;

type Chunk = Readonly<{ name: string; data: Buffer; next: number }>;

/** The chunk at `at`, or null when the file ends inside it or its checksum is wrong. */
function chunkAt(bytes: Buffer, at: number): Chunk | null {
  if (at + CHUNK_FRAME > bytes.length) return null;
  const length = bytes.readUInt32BE(at);
  const next = at + CHUNK_FRAME + length;
  if (next > bytes.length) return null;
  if (crc32(bytes.subarray(at + 4, next - 4)) !== bytes.readUInt32BE(next - 4)) return null;
  return { name: bytes.toString('latin1', at + 4, at + 8), data: bytes.subarray(at + 8, next - 4), next };
}

type Size = Readonly<{ width: number; height: number }>;

/** A PNG's size: its header first, every chunk whole, some picture data and its end last; else null. */
function pngSize(bytes: Buffer): Size | null {
  const header = chunkAt(bytes, PNG_START.length);
  if (header === null || header.name !== 'IHDR' || header.data.length !== IHDR_BYTES) return null;
  const size = { width: header.data.readUInt32BE(0), height: header.data.readUInt32BE(4) };
  let drawn = false;
  for (let chunk = chunkAt(bytes, header.next); chunk !== null; chunk = chunkAt(bytes, chunk.next)) {
    if (chunk.name === 'IHDR') return null;
    if (chunk.name === 'IEND') return drawn && chunk.next === bytes.length ? size : null;
    drawn = drawn || chunk.name === 'IDAT';
  }
  return null;
}

const isPng = (bytes: Buffer): boolean => bytes.subarray(0, PNG_START.length).equals(PNG_START);

function readAny(bytes: Buffer): ReadPicture | null {
  if (isPng(bytes)) {
    const size = pngSize(bytes);
    return size === null ? null : { type: 'image/png', ...size };
  }
  const jpeg = readJpeg(bytes);
  return jpeg.kind === 'jpeg' ? { type: 'image/jpeg', width: jpeg.width, height: jpeg.height } : null;
}

const sane = (side: number): boolean => side >= 1 && side <= PICTURE_MAX_SIDE;

/** What the bytes are, when they are the type `said` (a Content-Type header); else null. */
export function pictureOf(bytes: Buffer, said: string): ReadPicture | null {
  const type = said.split(';')[0]?.trim().toLowerCase();
  if (bytes.length === 0 || bytes.length > PICTURE_MAX_BYTES) return null;
  const read = readAny(bytes);
  return read !== null && read.type === type && sane(read.width) && sane(read.height) ? read : null;
}
