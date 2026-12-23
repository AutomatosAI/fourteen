// Synthetic Android builds for the APK/AAB scan's test (test-only): a ZIP writer with stored and
// deflated entries and data offsets it can place, an Android binary XML (AXML) writer with UTF-8 or
// UTF-16 string pools and names it can strip, aapt2's protobuf XmlNode for an AAB manifest, and
// ELF files with chosen PT_LOAD alignments. The android.R.attr ids are written out here, not taken
// from the script, so a wrong id in either fails the test. Fake secrets are joined from parts at
// run time, so this file holds none.

import { deflateRawSync } from 'node:zlib';

export const ANDROID = 'http://schemas.android.com/apk/res/android';
export const IDS = Object.freeze({
  name: 0x01010003,
  debuggable: 0x0101000f,
  targetSdkVersion: 0x01010270,
  allowBackup: 0x01010280,
  usesCleartextTraffic: 0x010104ec,
  networkSecurityConfig: 0x01010527,
});

// ── A ZIP ──────────────────────────────────────────────────────────────────────────────────

export type ZipEntry = Readonly<{
  name: string;
  data: Buffer;
  deflate?: boolean;
  /** Pad the local header's extra field so the data starts at a multiple of this. */
  align?: number;
  /** Bytes added after aligning: a data offset that is off by this much. */
  shift?: number;
}>;

function crc32(data: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

type Placed = Readonly<{
  entry: ZipEntry;
  body: Buffer;
  crc: number;
  offset: number;
  extra: number;
}>;

function header(signature: number, size: number): Buffer {
  const buffer = Buffer.alloc(size);
  buffer.writeUInt32LE(signature, 0);
  return buffer;
}

function localHeader(placed: Placed): Buffer {
  const { entry, body, crc, extra } = placed;
  const name = Buffer.from(entry.name);
  const local = header(0x04034b50, 30);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(entry.deflate ? 8 : 0, 8);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(body.length, 18);
  local.writeUInt32LE(entry.data.length, 22);
  local.writeUInt16LE(name.length, 26);
  local.writeUInt16LE(extra, 28);
  return Buffer.concat([local, name, Buffer.alloc(extra), body]);
}

function centralHeader(placed: Placed, flags: number): Buffer {
  const { entry, body, crc, offset } = placed;
  const name = Buffer.from(entry.name);
  const central = header(0x02014b50, 46);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(flags, 8);
  central.writeUInt16LE(entry.deflate ? 8 : 0, 10);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(body.length, 20);
  central.writeUInt32LE(entry.data.length, 24);
  central.writeUInt16LE(name.length, 28);
  central.writeUInt32LE(offset, 42);
  return Buffer.concat([central, name]);
}

function place(entries: readonly ZipEntry[]): { placed: Placed[]; end: number } {
  return entries.reduce<{ placed: Placed[]; end: number }>(
    ({ placed, end }, entry) => {
      const body = entry.deflate ? deflateRawSync(entry.data) : entry.data;
      const start = end + 30 + Buffer.byteLength(entry.name);
      const pad = entry.align ? (entry.align - (start % entry.align)) % entry.align : 0;
      const extra = pad + (entry.shift ?? 0);
      const item = { entry, body, crc: crc32(entry.data), offset: end, extra };
      return { placed: [...placed, item], end: start + extra + body.length };
    },
    { placed: [], end: 0 },
  );
}

/** A ZIP of the entries in order. `flags` (bit 0 = encrypted) goes in every central record. */
export function zip(entries: readonly ZipEntry[], flags = 0): Buffer {
  const { placed, end: offset } = place(entries);
  const central = Buffer.concat(placed.map((item) => centralHeader(item, flags)));
  const end = header(0x06054b50, 22);
  end.writeUInt16LE(placed.length, 8);
  end.writeUInt16LE(placed.length, 10);
  end.writeUInt32LE(central.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...placed.map(localHeader), central, end]);
}

/** Where an entry's data starts in the ZIP zip(entries) writes. */
export function dataOffset(entries: readonly ZipEntry[], name: string): number {
  const item = place(entries).placed.find((placed) => placed.entry.name === name);
  if (!item) throw new Error(`no entry ${name}`);
  return item.offset + 30 + Buffer.byteLength(name) + item.extra;
}

// ── A manifest, as a tree ──────────────────────────────────────────────────────────────────

export type AttrValue = string | boolean | number | Readonly<{ ref: number }>;
export type Attr = Readonly<{ name: string; value: AttrValue; android?: boolean; id?: number }>;
export type Element = Readonly<{
  name: string;
  attrs?: readonly Attr[];
  children?: readonly Element[];
}>;

/** An android: attribute, with its resource id when IDS knows it. */
export const a = (name: keyof typeof IDS | string, value: AttrValue): Attr => ({
  name,
  value,
  android: true,
  id: (IDS as Record<string, number>)[name],
});

export const el = (
  name: string,
  attrs: readonly Attr[] = [],
  children: readonly Element[] = [],
) => ({
  name,
  attrs,
  children,
});

// ── Android binary XML ─────────────────────────────────────────────────────────────────────

function chunk(type: number, headerSize: number, body: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt16LE(type, 0);
  head.writeUInt16LE(headerSize, 2);
  head.writeUInt32LE(8 + body.length, 4);
  return Buffer.concat([head, body]);
}

const u32 = (...values: number[]) => {
  const buffer = Buffer.alloc(values.length * 4);
  values.forEach((value, index) => buffer.writeUInt32LE(value >>> 0, index * 4));
  return buffer;
};

function encodeString(text: string, utf8: boolean): Buffer {
  if (utf8) {
    const bytes = Buffer.from(text, 'utf8');
    return Buffer.concat([Buffer.from([text.length, bytes.length]), bytes, Buffer.from([0])]);
  }
  const length = Buffer.alloc(2);
  length.writeUInt16LE(text.length, 0);
  return Buffer.concat([length, Buffer.from(text, 'utf16le'), Buffer.alloc(2)]);
}

function stringPoolChunk(strings: readonly string[], utf8: boolean): Buffer {
  const encoded = strings.map((text) => encodeString(text, utf8));
  const offsets = encoded.map((_, index) =>
    encoded.slice(0, index).reduce((sum, part) => sum + part.length, 0),
  );
  const data = Buffer.concat(encoded);
  const padded = Buffer.concat([data, Buffer.alloc((4 - (data.length % 4)) % 4)]);
  const headerRest = u32(strings.length, 0, utf8 ? 0x100 : 0, 28 + strings.length * 4, 0);
  return chunk(0x0001, 28, Buffer.concat([headerRest, u32(...offsets), padded]));
}

const allElements = (root: Element): Element[] => [
  root,
  ...(root.children ?? []).flatMap(allElements),
];

/**
 * An AndroidManifest.xml as Android binary XML. `stripNames` writes every attribute that has a
 * resource id with an empty name, as a release build's name stripping does.
 */
export function axml(
  root: Element,
  options: { utf16?: boolean; stripNames?: boolean } = {},
): Buffer {
  const withIds = allElements(root).flatMap((e) =>
    (e.attrs ?? []).filter((x) => x.id !== undefined),
  );
  const ids = [...new Set(withIds.map((x) => x.id as number))];
  const idName = new Map(withIds.map((x) => [x.id as number, options.stripNames ? '' : x.name]));
  const strings: string[] = ids.map((id) => idName.get(id) ?? '');
  const index = (text: string) => {
    const found = strings.indexOf(text, ids.length);
    if (found >= 0) return found;
    strings.push(text);
    return strings.length - 1;
  };
  const attrName = (x: Attr) => (x.id === undefined ? index(x.name) : ids.indexOf(x.id));
  const nsIndex = index(ANDROID);
  const prefix = index('android');
  const body: Buffer[] = [];
  const typed = (value: AttrValue): [number, number, number] => {
    if (typeof value === 'boolean') return [0xffffffff, 0x12, value ? 0xffffffff : 0];
    if (typeof value === 'number') return [0xffffffff, 0x10, value];
    if (typeof value === 'object') return [0xffffffff, 0x01, value.ref];
    const at = index(value);
    return [at, 0x03, at];
  };
  const write = (element: Element) => {
    const attrs = (element.attrs ?? []).map((x) => {
      const [raw, type, data] = typed(x.value);
      const typedValue = Buffer.alloc(8);
      typedValue.writeUInt16LE(8, 0);
      typedValue[3] = type;
      typedValue.writeUInt32LE(data >>> 0, 4);
      return Buffer.concat([u32(x.android ? nsIndex : 0xffffffff, attrName(x), raw), typedValue]);
    });
    const ext = Buffer.alloc(20);
    ext.writeUInt32LE(0xffffffff, 0);
    ext.writeUInt32LE(index(element.name), 4);
    ext.writeUInt16LE(20, 8);
    ext.writeUInt16LE(20, 10);
    ext.writeUInt16LE(attrs.length, 12);
    body.push(chunk(0x0102, 16, Buffer.concat([u32(1, 0xffffffff), ext, ...attrs])));
    (element.children ?? []).forEach(write);
    body.push(chunk(0x0103, 16, u32(1, 0xffffffff, 0xffffffff, index(element.name))));
  };
  write(root);
  const namespace = (type: number) => chunk(type, 16, u32(1, 0xffffffff, prefix, nsIndex));
  const inner = Buffer.concat([
    stringPoolChunk(strings, !options.utf16),
    chunk(0x0180, 8, u32(...ids)),
    namespace(0x0100),
    ...body,
    namespace(0x0101),
  ]);
  return chunk(0x0003, 8, inner);
}

// ── aapt2's protobuf XmlNode ───────────────────────────────────────────────────────────────

function varint(value: number): Buffer {
  const bytes: number[] = [];
  let rest = BigInt.asUintN(64, BigInt(value));
  do {
    const low = Number(rest & 0x7fn);
    rest >>= 7n;
    bytes.push(rest > 0n ? low | 0x80 : low);
  } while (rest > 0n);
  return Buffer.from(bytes);
}

const field = (no: number, wire: number, payload: Buffer) =>
  Buffer.concat([varint((no << 3) | wire), payload]);
const bytesField = (no: number, payload: Buffer) =>
  field(no, 2, Buffer.concat([varint(payload.length), payload]));
const textField = (no: number, text: string) => bytesField(no, Buffer.from(text, 'utf8'));
const intField = (no: number, value: number) => field(no, 0, varint(value));

function compiledItem(value: AttrValue): Buffer {
  if (typeof value === 'object') return bytesField(1, intField(2, value.ref));
  if (typeof value === 'boolean') return bytesField(7, intField(8, value ? 1 : 0));
  if (typeof value === 'number') return bytesField(7, intField(6, value));
  return bytesField(2, textField(1, value));
}

function protoAttr(x: Attr, stripNames: boolean): Buffer {
  return Buffer.concat([
    x.android ? textField(1, ANDROID) : Buffer.alloc(0),
    textField(2, stripNames && x.id !== undefined ? '' : x.name),
    textField(3, typeof x.value === 'object' ? `@0x${x.value.ref.toString(16)}` : String(x.value)),
    field(4, 2, varint(0)),
    x.id === undefined ? Buffer.alloc(0) : intField(5, x.id),
    bytesField(6, compiledItem(x.value)),
  ]);
}

function protoElement(element: Element, depth: number, stripNames: boolean): Buffer {
  const declaration =
    depth === 0
      ? [bytesField(1, Buffer.concat([textField(1, 'android'), textField(2, ANDROID)]))]
      : [];
  const children = (element.children ?? []).map((child) =>
    bytesField(5, protoNode(child, depth + 1, stripNames)),
  );
  return Buffer.concat([
    ...declaration,
    textField(3, element.name),
    ...(element.attrs ?? []).map((x) => bytesField(4, protoAttr(x, stripNames))),
    bytesField(5, textField(2, '\n  ')),
    ...children,
  ]);
}

function protoNode(element: Element, depth: number, stripNames: boolean): Buffer {
  return Buffer.concat([
    bytesField(1, protoElement(element, depth, stripNames)),
    bytesField(3, intField(1, 1)),
  ]);
}

/** An AAB's base/manifest/AndroidManifest.xml: aapt2's XmlNode, with a text child and sources. */
export function protoManifest(root: Element, options: { stripNames?: boolean } = {}): Buffer {
  return protoNode(root, 0, options.stripNames ?? false);
}

// ── ELF ────────────────────────────────────────────────────────────────────────────────────

/** A minimal little-endian ELF: one PT_LOAD per alignment, plus a PT_DYNAMIC aligned to 8. */
export function elf(bits: 32 | 64, aligns: readonly number[], padTo = 512): Buffer {
  const wide = bits === 64;
  const [ehSize, phSize] = wide ? [64, 56] : [52, 32];
  const headers = [...aligns.map((align) => [1, align]), [2, 8]];
  const file = Buffer.alloc(Math.max(padTo, ehSize + phSize * headers.length));
  file.writeUInt32BE(0x7f454c46, 0);
  file[4] = wide ? 2 : 1;
  file[5] = 1;
  file[6] = 1;
  if (wide) file.writeBigUInt64LE(BigInt(ehSize), 0x20);
  else file.writeUInt32LE(ehSize, 0x1c);
  file.writeUInt16LE(phSize, wide ? 0x36 : 0x2a);
  file.writeUInt16LE(headers.length, wide ? 0x38 : 0x2c);
  headers.forEach(([type, align], index) => {
    const at = ehSize + index * phSize;
    file.writeUInt32LE(type, at);
    if (wide) file.writeBigUInt64LE(BigInt(align), at + 48);
    else file.writeUInt32LE(align, at + 28);
  });
  return file;
}

// ── Fake secrets, joined at run time ───────────────────────────────────────────────────────

const BODY = 'A1b2C3d4E5f6G7h8J9k0';
export const FAKE = Object.freeze({
  automatos: () => ['ak', 'srv', BODY].join('_'),
  clerk: () => ['sk', 'live', BODY.repeat(2)].join('_'),
  webhook: () => ['whsec', BODY].join('_'),
  pem: () =>
    [['-----BEGIN', 'PRIVATE', 'KEY-----'].join(' '), 'MIIEv'.padEnd(64, 'Qx9')].join('\n'),
  serviceAccount: () => `{"type":"service_account","${['private', 'key'].join('_')}":"x"}`,
  aws: () => ['AK', 'IA', 'Q7XZ3M2K9P4R8T6W'].join(''),
  firebase: () => ['AI', 'za', 'Sy', 'B'.repeat(33)].join(''),
});
