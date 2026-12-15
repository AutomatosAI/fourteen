// JPEG files for the tests, built segment by segment: the structure a phone's camera writes (SOI,
// JFIF, an Exif block carrying a GPS position, a comment, the tables, the frame, a scan with its
// entropy-coded data, restart markers and stuffed bytes, EOI). Decoders are not the point: the
// server reads the structure, and these hold every case of it.

const seg = (marker: number, payload: readonly number[]): number[] => {
  const length = payload.length + 2;
  return [0xff, marker, length >> 8, length & 0xff, ...payload];
};

const ascii = (text: string): number[] => [...Buffer.from(text, 'latin1')];

/** An Exif APP1: a TIFF header (little-endian) and IFD0 pointing at a GPS IFD with N 38° 42' 36". */
export function exifWithGps(): number[] {
  const tiff = [
    ...ascii('II'),
    0x2a,
    0x00,
    0x08,
    0x00,
    0x00,
    0x00, // header, IFD0 at 8
    0x01,
    0x00, // one entry
    0x25,
    0x88,
    0x04,
    0x00,
    0x01,
    0x00,
    0x00,
    0x00,
    0x1a,
    0x00,
    0x00,
    0x00, // GPSInfo (0x8825) -> 26
    0x00,
    0x00,
    0x00,
    0x00, // no next IFD
    0x02,
    0x00, // GPS IFD: two entries
    0x01,
    0x00,
    0x02,
    0x00,
    0x02,
    0x00,
    0x00,
    0x00,
    ...ascii('N'),
    0x00,
    0x00,
    0x00, // GPSLatitudeRef "N"
    0x02,
    0x00,
    0x05,
    0x00,
    0x03,
    0x00,
    0x00,
    0x00,
    0x30,
    0x00,
    0x00,
    0x00, // GPSLatitude, 3 rationals at 48
    0x00,
    0x00,
    0x00,
    0x00,
    38,
    0,
    0,
    0,
    1,
    0,
    0,
    0,
    42,
    0,
    0,
    0,
    1,
    0,
    0,
    0,
    36,
    0,
    0,
    0,
    1,
    0,
    0,
    0,
  ];
  return seg(0xe1, [...ascii('Exif'), 0x00, 0x00, ...tiff]);
}

const JFIF = seg(0xe0, [
  ...ascii('JFIF'),
  0x00,
  0x01,
  0x01,
  0x00,
  0x00,
  0x01,
  0x00,
  0x01,
  0x00,
  0x00,
]);
const COMMENT = seg(0xfe, ascii('taken at home, 12 Rua das Flores'));
const XMP = seg(
  0xe1,
  ascii('http://ns.adobe.com/xap/1.0/\u0000<x:xmpmeta>GPSLatitude</x:xmpmeta>'),
);
const IPTC = seg(0xed, ascii('Photoshop 3.0\u00008BIM location'));
const DQT = seg(0xdb, [0x00, ...new Array<number>(64).fill(1)]);
const DHT = seg(0xc4, [0x00, 1, ...new Array<number>(15).fill(0), 0x00]);

function sof(width: number, height: number, marker = 0xc0): number[] {
  return seg(marker, [
    0x08,
    height >> 8,
    height & 0xff,
    width >> 8,
    width & 0xff,
    0x01,
    0x01,
    0x11,
    0x00,
  ]);
}

const SOS = seg(0xda, [0x01, 0x01, 0x00, 0x00, 0x3f, 0x00]);
/** Entropy-coded data with a stuffed FF 00 and a restart marker inside it. */
const SCAN = [0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd0, 0x78, 0x9a];

export type JpegParts = Readonly<{
  width?: number;
  height?: number;
  metadata?: boolean;
  end?: boolean;
}>;

/** A JPEG of the given size; with metadata (default) it carries JFIF, Exif with GPS, XMP, IPTC and a comment. */
export function jpeg(parts: JpegParts = {}): Buffer {
  const { width = 1600, height = 1200, metadata = true, end = true } = parts;
  const extra = metadata ? [...JFIF, ...exifWithGps(), ...XMP, ...IPTC, ...COMMENT] : [];
  return Buffer.from([
    0xff,
    0xd8,
    ...extra,
    ...DQT,
    ...sof(width, height),
    ...DHT,
    ...SOS,
    ...SCAN,
    ...(end ? [0xff, 0xd9] : []),
  ]);
}

/** The same picture with no metadata at all: what the server must keep of jpeg(). */
export function bareJpeg(width = 1600, height = 1200): Buffer {
  return jpeg({ width, height, metadata: false });
}

/** A 1x1 frame and its scan, then a second frame of 65,535 x 65,535 with its own scan. */
export function twoFrames(): Buffer {
  return Buffer.from([
    0xff,
    0xd8,
    ...DQT,
    ...sof(1, 1),
    ...DHT,
    ...SOS,
    ...SCAN,
    ...sof(65535, 65535),
    ...SOS,
    ...SCAN,
    0xff,
    0xd9,
  ]);
}

/** A progressive picture (SOF2): one frame, three scans, a table between two of them. */
export function progressiveJpeg(width = 800, height = 600): Buffer {
  return Buffer.from([
    0xff,
    0xd8,
    ...DQT,
    ...sof(width, height, 0xc2),
    ...DHT,
    ...SOS,
    ...SCAN,
    ...DHT,
    ...SOS,
    ...SCAN,
    ...SOS,
    ...SCAN,
    0xff,
    0xd9,
  ]);
}

/** A JPEG carrying JPGn extension segments (F0 and FD) before its frame. */
export function withExtensions(): Buffer {
  return Buffer.from([
    0xff,
    0xd8,
    ...seg(0xf0, ascii('MARK-EXT-0')),
    ...seg(0xfd, ascii('MARK-EXT-D')),
    ...DQT,
    ...sof(1600, 1200),
    ...DHT,
    ...SOS,
    ...SCAN,
    0xff,
    0xd9,
  ]);
}

/** A PNG's first bytes. */
export const PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

/** True when the bytes hold the marker FF `marker` anywhere. */
export function holdsMarker(bytes: Buffer, marker: number): boolean {
  return bytes.includes(Buffer.from([0xff, marker]));
}
