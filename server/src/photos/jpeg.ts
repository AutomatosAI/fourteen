// A JPEG as the server takes it (docs/api.md, POST /v1/photos): what the file is, decided from its
// own bytes and never from a header the phone sent; its size, read from its frame header; and the
// file again with every metadata segment left out. The phone already re-encodes each picture so
// nothing but the picture is in it; this is the server's own second pass.
//
// Kept: the segments a decoder needs (tables, the frame, the scans and their entropy-coded data,
// restart markers). Dropped: every APPn segment (APP0 to APP15: JFIF and its thumbnail, Exif with
// any place, XMP, ICC, IPTC/Photoshop in APP13, Adobe), every comment (COM) and every JPGn
// extension segment (F0 to FD), which a baseline or progressive picture never needs. A file with a
// second frame header is unreadable: the size read is the only size a decoder may meet, so a small
// first frame cannot hide a huge second one. Pure: no I/O.

/** What a file is, read from its bytes. */
export type JpegRead =
  | Readonly<{ kind: 'jpeg'; width: number; height: number; bytes: Buffer }>
  | Readonly<{ kind: 'not_jpeg' }>
  | Readonly<{ kind: 'unreadable' }>;

const MARK = 0xff;
const SOI = 0xd8;
const EOI = 0xd9;
const SOS = 0xda;
const COM = 0xfe;
const TEM = 0x01;
const APP_FIRST = 0xe0;
const APP_LAST = 0xef;
const JPG_FIRST = 0xf0;
const JPG_LAST = 0xfd;
const RST_FIRST = 0xd0;
const RST_LAST = 0xd7;
/** Start-of-frame markers that carry the picture's size (not DHT C4, JPG C8 or DAC CC). */
const FRAMES: ReadonlySet<number> = new Set([
  0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
]);

const isDropped = (marker: number): boolean =>
  (marker >= APP_FIRST && marker <= APP_LAST) ||
  (marker >= JPG_FIRST && marker <= JPG_LAST) ||
  marker === COM;
const isRestart = (marker: number): boolean => marker >= RST_FIRST && marker <= RST_LAST;

/** True when the bytes begin as a JPEG does: FF D8 FF. */
export function looksLikeJpeg(bytes: Uint8Array): boolean {
  return bytes.length >= 3 && bytes[0] === MARK && bytes[1] === SOI && bytes[2] === MARK;
}

type Size = Readonly<{ width: number; height: number }>;

type Walk = { at: number; size: Size | null; kept: Buffer[]; scanned: boolean };

/** The end of the entropy-coded data that starts at `from`: the index of the next real marker. */
function scanEnd(bytes: Buffer, from: number): number {
  let at = from;
  while (at < bytes.length - 1) {
    if (bytes[at] === MARK) {
      const next = bytes[at + 1] ?? 0;
      if (next !== 0 && next !== MARK && !isRestart(next)) return at;
    }
    at += 1;
  }
  return -1;
}

function frameSize(segment: Buffer): Size | null {
  // FF Cn, length (2), precision (1), height (2), width (2)
  if (segment.length < 9) return null;
  const height = segment.readUInt16BE(5);
  const width = segment.readUInt16BE(7);
  return width > 0 && height > 0 ? { width, height } : null;
}

/** A marker with no length after it (EOI, a restart, TEM): kept as it is. */
function bareMarker(bytes: Buffer, walk: Walk, at: number, marker: number): boolean | 'end' {
  walk.kept.push(bytes.subarray(at, at + 2));
  walk.at = at + 2;
  return marker === EOI ? 'end' : true;
}

/** One marker segment from `walk.at`: kept or dropped; false when the file cannot be read on. */
function step(bytes: Buffer, walk: Walk): boolean | 'end' {
  if (bytes[walk.at] !== MARK) return false;
  let at = walk.at;
  while (bytes[at + 1] === MARK) at += 1; // fill bytes
  const marker = bytes[at + 1];
  if (marker === undefined) return false;
  if (marker === EOI || isRestart(marker) || marker === TEM)
    return bareMarker(bytes, walk, at, marker);
  return segment(bytes, walk, at, marker);
}

/** A marker segment with its length: kept (its frame size read, once) or dropped. */
function segment(bytes: Buffer, walk: Walk, at: number, marker: number): boolean {
  if (at + 4 > bytes.length) return false;
  const end = at + 2 + bytes.readUInt16BE(at + 2);
  if (end > bytes.length || end < at + 4) return false;
  const piece = bytes.subarray(at, end);
  if (FRAMES.has(marker)) {
    if (walk.size !== null) return false;
    walk.size = frameSize(piece);
    if (walk.size === null) return false;
  }
  if (!isDropped(marker)) walk.kept.push(piece);
  walk.at = end;
  return marker === SOS ? scanFrom(bytes, walk) : true;
}

/** After a scan's header: its entropy-coded data, kept whole, up to the next marker. */
function scanFrom(bytes: Buffer, walk: Walk): boolean {
  const end = scanEnd(bytes, walk.at);
  if (end < 0) return false;
  walk.kept.push(bytes.subarray(walk.at, end));
  walk.at = end;
  walk.scanned = true;
  return true;
}

/** Reads the file: a JPEG with its size and its bytes with no metadata, or why it is not one. */
export function readJpeg(input: Uint8Array): JpegRead {
  if (!looksLikeJpeg(input)) return { kind: 'not_jpeg' };
  const bytes = Buffer.from(input.buffer, input.byteOffset, input.byteLength);
  const walk: Walk = { at: 2, size: null, kept: [bytes.subarray(0, 2)], scanned: false };
  for (;;) {
    const went = step(bytes, walk);
    if (went === false) return { kind: 'unreadable' };
    if (went === 'end') break;
  }
  if (walk.size === null || !walk.scanned) return { kind: 'unreadable' };
  return {
    kind: 'jpeg',
    width: walk.size.width,
    height: walk.size.height,
    bytes: Buffer.concat(walk.kept),
  };
}
