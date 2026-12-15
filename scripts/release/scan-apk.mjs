// Android release-binary scan, the APK and AAB twin of scan-ipa.mjs. Gradle dependencies
// (clerk-android, ShortcutBadger, androidx) bring manifests and native libraries that are not in
// node_modules, so only the built file shows the merged result.
//
//   node scripts/release/scan-apk.mjs <app.apk | app.aab> [--server-url <https url>]
//                                     [--publishable-key <pk_...>]
//
// One line per check. manifest: the APK's Android binary XML (UTF-8 or UTF-16 string pool,
// resource map, typed values) or the AAB's aapt2 protobuf XmlNode; attributes are read by resource
// id as well as by name (a release build can strip names). permissions: each <uses-permission
// (-sdk-23)> is `allowed` in docs/release/android-permissions.json; a `denied` one fails with its
// reason; one this manifest defines (<permission>) under the app's package is the app's own.
// package, targetSdk: as app.json. application: debuggable and usesCleartextTraffic not true,
// allowBackup exactly false (missing = Android's default, true); a networkSecurityConfig fails
// "read it by hand" (resources.arsc is not looked up). 16 KB pages: every 64-bit (base/)lib/*/*.so
// has every PT_LOAD p_align >= 16384 and, stored in an APK, a data offset that is a multiple of
// 16384; 32-bit ones are reported only; no 64-bit library fails. secrets: every entry, as latin1
// and with NULs taken out (UTF-16), for check-no-keys.mjs's shapes plus PEM private keys, a
// "private_key" field and AWS key ids: the entry and the shape, never the value. A Firebase Web
// API key (AIza, google-services.json) is info: expected with push, not a secret by Google's docs.
// build values: the server URL and Clerk publishable key (flags, else EXPO_PUBLIC_SERVER_URL and
// EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY) are bytes in (base/)assets/index.android.bundle (Hermes keeps
// ASCII strings as plain bytes); not given = FAIL "not checked", a pk_ shape seen = info only.
//
// Exit 0 PASS, 1 a check failed, 2 the scan could not run (arguments, not a ZIP, zip64, an
// encrypted entry or unknown method, an unreadable manifest). Node 22 alone: the central
// directory is read here, deflate through node:zlib, one entry at a time in chunks; nothing is
// extracted, uploaded or fetched. AAB fields from aapt2's Resources.proto (AOSP main, Dec 2026):
// XmlNode {element 1}; XmlElement {name 3, attribute 4, child 5}; XmlAttribute {namespace_uri 1,
// name 2, value 3, resource_id 5, compiled_item 6}; Item {ref 1, prim 7}; Reference {id 2};
// Primitive {int_decimal_value 6, int_hexadecimal_value 7, boolean_value 8}.

import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { pipeline } from 'node:stream';
import { fileURLToPath, pathToFileURL } from 'node:url';
import zlib from 'node:zlib';

import { KEY_SHAPES } from '../check-no-keys.mjs';

/** Bytes scanned per window; each window repeats the last OVERLAP bytes of the one before. */
export const CHUNK_BYTES = 1024 * 1024;
export const PAGE_BYTES = 16384;
export const APP_JSON_PATH = fileURLToPath(new URL('../../app.json', import.meta.url));
export const PERMISSIONS_PATH = fileURLToPath(
  new URL('../../docs/release/android-permissions.json', import.meta.url),
);
export const ANDROID_NS = 'http://schemas.android.com/apk/res/android';
/** android.R.attr ids: how an attribute is found when a release build strips its name. */
export const ATTR = Object.freeze({
  name: 0x01010003,
  debuggable: 0x0101000f,
  targetSdkVersion: 0x01010270,
  allowBackup: 0x01010280,
  usesCleartextTraffic: 0x010104ec,
  networkSecurityConfig: 0x01010527,
});

const USAGE =
  'usage: node scripts/release/scan-apk.mjs <app.apk | app.aab> [--server-url <https url>] [--publishable-key <pk_...>]';
const OVERLAP = 512;
const MAX_MANIFEST_BYTES = 16 * 1024 * 1024;
const ELF_HEAD_BYTES = 64 * 1024;
const NO_INDEX = 0xffffffff;
const layout = (kind, manifest, base) => ({
  kind,
  manifest,
  bundle: `${base}assets/index.android.bundle`,
  lib: new RegExp(`^${base}lib/([^/]+)/[^/]+\\.so$`),
});
const LAYOUTS = Object.freeze([
  layout('AAB', 'base/manifest/AndroidManifest.xml', 'base/'),
  layout('APK', 'AndroidManifest.xml', ''),
]);

/** A scan that cannot run: bad arguments, not a ZIP this reader supports, no manifest (exit 2). */
export class ScanError extends Error {}

const SIG = Object.freeze({ end: 0x06054b50, central: 0x02014b50, local: 0x04034b50 });
const MAX32 = 0xffffffff;

function readAt(fd, position, length) {
  const buffer = Buffer.alloc(length);
  if (fs.readSync(fd, buffer, 0, length, position) !== length) {
    throw new ScanError(`the file ends early (${length} bytes wanted at ${position})`);
  }
  return buffer;
}

/** The end-of-central-directory record: where the directory is and how many entries it holds. */
function endRecord(fd, size) {
  const length = Math.min(size, 22 + 0xffff);
  const tail = length < 22 ? Buffer.alloc(0) : readAt(fd, size - length, length);
  const at = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]), length - 22);
  if (at < 0) throw new ScanError('not a ZIP file (no end of central directory)');
  const count = tail.readUInt16LE(at + 10);
  const [cdSize, cdOffset] = [tail.readUInt32LE(at + 12), tail.readUInt32LE(at + 16)];
  const locator = at >= 20 && tail.readUInt32LE(at - 20) === 0x07064b50;
  if (locator || count === 0xffff || cdOffset === MAX32) {
    throw new ScanError('a zip64 archive (over 4 GiB or 65535 entries): not supported');
  }
  if (cdOffset + cdSize > size) throw new ScanError('the central directory lies outside the file');
  return { count, cdSize, cdOffset };
}

function centralRecord(cd, at) {
  if (at + 46 > cd.length || cd.readUInt32LE(at) !== SIG.central) {
    throw new ScanError(`a bad central directory record at ${at}`);
  }
  const nameEnd = at + 46 + cd.readUInt16LE(at + 28);
  const entry = {
    name: cd.toString('utf8', at + 46, nameEnd),
    flags: cd.readUInt16LE(at + 8),
    method: cd.readUInt16LE(at + 10),
    compressedSize: cd.readUInt32LE(at + 20),
    size: cd.readUInt32LE(at + 24),
    localOffset: cd.readUInt32LE(at + 42),
  };
  return { entry, next: nameEnd + cd.readUInt16LE(at + 30) + cd.readUInt16LE(at + 32) };
}

function supported(entry) {
  if ((entry.flags & 1) !== 0) throw new ScanError(`${entry.name}: an encrypted entry`);
  if (entry.method !== 0 && entry.method !== 8) {
    throw new ScanError(`${entry.name}: compression method ${entry.method} (only stored, deflate)`);
  }
  if ([entry.compressedSize, entry.size, entry.localOffset].includes(MAX32)) {
    throw new ScanError(`${entry.name}: a zip64 entry, not supported`);
  }
  return entry;
}

/** Where an entry's data starts: after its local header, whose extra field may differ. */
function dataOffsetOf(fd, entry) {
  const local = readAt(fd, entry.localOffset, 30);
  if (local.readUInt32LE(0) !== SIG.local) {
    throw new ScanError(`${entry.name}: no local header at ${entry.localOffset}`);
  }
  return entry.localOffset + 30 + local.readUInt16LE(26) + local.readUInt16LE(28);
}

/**
 * The archive's entries from its central directory, each with the offset its data starts at.
 * @returns {{ name: string, flags: number, method: number, compressedSize: number, size: number, localOffset: number, dataOffset: number }[]}
 */
export function listEntries(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const { count, cdSize, cdOffset } = endRecord(fd, fs.fstatSync(fd).size);
    const cd = readAt(fd, cdOffset, cdSize);
    const entries = [];
    for (let index = 0, at = 0; index < count; index += 1) {
      const { entry, next } = centralRecord(cd, at);
      entries.push(Object.freeze({ ...supported(entry), dataOffset: dataOffsetOf(fd, entry) }));
      at = next;
    }
    return entries;
  } finally {
    fs.closeSync(fd);
  }
}

/** An entry's bytes, inflated where deflated, a chunk at a time; never the whole entry. */
export async function* entryChunks(file, entry) {
  if (entry.compressedSize === 0) return;
  const end = entry.dataOffset + entry.compressedSize - 1;
  const range = { start: entry.dataOffset, end, highWaterMark: CHUNK_BYTES };
  const raw = fs.createReadStream(file, range);
  // pipeline destroys both streams on a failure and the loop below rethrows it: nothing to add.
  const source = entry.method === 0 ? raw : pipeline(raw, zlib.createInflateRaw(), () => {});
  let total = 0;
  for await (const chunk of source) {
    total += chunk.length;
    if (total > entry.size) throw new ScanError(`${entry.name}: more bytes than its ${entry.size}`);
    yield chunk;
  }
  if (total !== entry.size) {
    throw new ScanError(`${entry.name}: ${total} bytes read, the directory says ${entry.size}`);
  }
}

/** Secret shapes: check-no-keys.mjs's own (imported), then the ones only a build can hold. */
export const SECRET_SHAPES = Object.freeze([
  ...KEY_SHAPES.map(({ kind, shape }) => ({ name: `${kind} key (check-no-keys.mjs)`, shape })),
  {
    name: 'a PEM private key (BEGIN ... PRIVATE KEY)',
    shape:
      /-----BEGIN (?:RSA |EC |DSA |OPENSSH |ENCRYPTED )?PRIVATE KEY-----(?:\\n|\s)*[0-9A-Za-z+/]{32}/,
  },
  { name: 'a service-account "private_key" field', shape: /"private_key"\s*:\s*"/ },
  { name: 'an AWS key id (AKIA)', shape: /(?<![0-9A-Z])(?:AKIA|ASIA)[0-9A-Z]{16}(?![0-9A-Z])/ },
]);
/** Expected in a build with push: google-services.json's key, not a secret by Google's docs. */
export const EXPECTED_SHAPES = Object.freeze([
  { name: 'a Firebase Web API key (AIza)', shape: /AIza[0-9A-Za-z_-]{35}/ },
]);
/** A Clerk publishable key's shape: what the bundle shows when no exact value is given. */
const PUBLISHABLE_SHAPES = Object.freeze([
  { name: 'pk_live_ shape', shape: /(?<![0-9A-Za-z])pk_live_[0-9A-Za-z]{16,}/ },
  { name: 'pk_test_ shape', shape: /(?<![0-9A-Za-z])pk_test_[0-9A-Za-z]{16,}/ },
]);

const shapeProbe = ({ name, shape }) => ({ name, test: (reading) => shape.test(reading) });

/** The names of the probes that hold in a window, read as latin1 and with its NULs taken out. */
function probe(window, probes) {
  const text = window.toString('latin1');
  const readings = [text, text.replaceAll('\0', '')];
  return probes.filter(({ test }) => readings.some(test)).map(({ name }) => name);
}

/** The names of the shapes found in some bytes; never the values. */
export function findSecrets(bytes, shapes = SECRET_SHAPES) {
  return probe(Buffer.from(bytes), shapes.map(shapeProbe));
}

/** Tests windows of about CHUNK_BYTES, each starting with the last `overlap` bytes before it. */
function probeSink(probes, overlap = OVERLAP) {
  const found = new Set();
  let carry = Buffer.alloc(0);
  let pending = [];
  const flush = () => {
    if (pending.length === 0) return;
    const window = Buffer.concat([carry, ...pending]);
    probe(window, probes).forEach((name) => found.add(name));
    carry = Buffer.from(window.subarray(Math.max(0, window.length - overlap)));
    pending = [];
  };
  const push = (chunk) => {
    pending = [...pending, chunk];
    if (pending.reduce((sum, part) => sum + part.length, 0) >= CHUNK_BYTES) flush();
  };
  return { push, finish: flush, found: () => [...found] };
}

/** Keeps an entry's first `cap` bytes, and whether that was all of it. */
function headSink(cap) {
  let parts = [];
  let length = 0;
  const push = (chunk) => {
    const take = chunk.subarray(0, Math.max(0, cap - length));
    parts = take.length === 0 ? parts : [...parts, Buffer.from(take)];
    length += chunk.length;
  };
  return { push, finish: () => {}, bytes: () => Buffer.concat(parts), whole: () => length <= cap };
}

/** The bundle's probes: each given value exactly, and the publishable key's shape. */
function valueProbes(values) {
  const exact = Object.entries(values)
    .filter(([, value]) => value !== undefined)
    .map(([name, value]) => ({ name, test: (reading) => reading.includes(value) }));
  return [...exact, ...PUBLISHABLE_SHAPES.map(shapeProbe)];
}

/** One entry read once: its secrets, and the manifest, ELF head or bundle values it holds. */
async function readEntry(file, entry, where, values) {
  const secrets = probeSink([...SECRET_SHAPES, ...EXPECTED_SHAPES].map(shapeProbe));
  const manifest = entry.name === where.manifest ? headSink(MAX_MANIFEST_BYTES) : undefined;
  const lib = where.lib.exec(entry.name);
  const elf = lib ? headSink(ELF_HEAD_BYTES) : undefined;
  const bundle = entry.name === where.bundle ? probeSink(valueProbes(values)) : undefined;
  const sinks = [secrets, manifest, elf, bundle].filter((sink) => sink !== undefined);
  for await (const chunk of entryChunks(file, entry)) sinks.forEach((sink) => sink.push(chunk));
  sinks.forEach((sink) => sink.finish());
  if (manifest && !manifest.whole()) throw new ScanError(`${entry.name} is over 16 MiB`);
  return {
    entry,
    secrets: secrets.found(),
    manifest: manifest?.bytes(),
    lib: lib ? { abi: lib[1], ...elfInfo(elf.bytes()) } : undefined,
    bundle: bundle?.found(),
  };
}

const CHUNK = Object.freeze({ pool: 0x0001, xml: 0x0003, start: 0x0102, end: 0x0103, ids: 0x0180 });
const TYPE = Object.freeze({ ref: 0x01, string: 0x03, dec: 0x10, hex: 0x11, bool: 0x12 });

/** A UTF-8 pool string's length field: one byte, or two when the high bit is set. */
function utf8Length(chunk, at) {
  const first = chunk[at];
  return first & 0x80 ? [((first & 0x7f) << 8) | chunk[at + 1], 2] : [first, 1];
}

function poolString(chunk, at, utf8) {
  if (utf8) {
    const [, charsSize] = utf8Length(chunk, at);
    const [bytes, bytesSize] = utf8Length(chunk, at + charsSize);
    const from = at + charsSize + bytesSize;
    return chunk.toString('utf8', from, from + bytes);
  }
  const first = chunk.readUInt16LE(at);
  const long = (first & 0x8000) !== 0;
  const length = long ? ((first & 0x7fff) << 16) | chunk.readUInt16LE(at + 2) : first;
  const from = at + (long ? 4 : 2);
  return chunk.toString('utf16le', from, from + length * 2);
}

function stringPool(chunk) {
  const headerSize = chunk.readUInt16LE(2);
  const utf8 = (chunk.readUInt32LE(16) & 0x100) !== 0;
  const start = chunk.readUInt32LE(20);
  return Array.from({ length: chunk.readUInt32LE(8) }, (_, index) =>
    poolString(chunk, start + chunk.readUInt32LE(headerSize + index * 4), utf8),
  );
}

function typedValue(type, data, raw, strings) {
  if (type === TYPE.bool) return data !== 0;
  if (type === TYPE.dec || type === TYPE.hex) return data | 0;
  if (type === TYPE.ref) return { ref: data };
  if (raw !== NO_INDEX) return strings[raw] ?? '';
  return type === TYPE.string ? (strings[data] ?? '') : { type, data };
}

function binaryAttr(chunk, at, doc) {
  const name = chunk.readUInt32LE(at + 4);
  const [raw, data] = [chunk.readUInt32LE(at + 8), chunk.readUInt32LE(at + 16)];
  return {
    ns: doc.strings[chunk.readUInt32LE(at)] ?? '',
    name: doc.strings[name] ?? '',
    id: doc.ids[name] ?? 0,
    value: typedValue(chunk[at + 15], data, raw, doc.strings),
  };
}

function startElement(chunk, doc) {
  const ext = chunk.readUInt16LE(2);
  const first = ext + chunk.readUInt16LE(ext + 8);
  const size = chunk.readUInt16LE(ext + 10);
  const attrs = Array.from({ length: chunk.readUInt16LE(ext + 12) }, (_, index) =>
    binaryAttr(chunk, first + index * size, doc),
  );
  return { name: doc.strings[chunk.readUInt32LE(ext + 4)] ?? '', depth: doc.depth, attrs };
}

const words = (chunk, from) =>
  Array.from({ length: (chunk.length - from) >> 2 }, (_, i) => chunk.readUInt32LE(from + i * 4));

function readChunk(chunk, doc) {
  const type = chunk.readUInt16LE(0);
  if (type === CHUNK.pool) return { ...doc, strings: stringPool(chunk) };
  if (type === CHUNK.ids) return { ...doc, ids: words(chunk, chunk.readUInt16LE(2)) };
  if (type === CHUNK.start) {
    return { ...doc, elements: [...doc.elements, startElement(chunk, doc)], depth: doc.depth + 1 };
  }
  return type === CHUNK.end ? { ...doc, depth: doc.depth - 1 } : doc;
}

/**
 * The elements of an Android binary XML document, in order, each with its depth (0 = the root).
 * @returns {{ name: string, depth: number, attrs: { ns: string, name: string, id: number, value: unknown }[] }[]}
 */
export function parseBinaryXml(bytes) {
  if (bytes.length < 8 || bytes.readUInt16LE(0) !== CHUNK.xml) {
    throw new ScanError('AndroidManifest.xml is not Android binary XML');
  }
  let doc = { strings: [], ids: [], elements: [], depth: 0 };
  for (let at = bytes.readUInt16LE(2), size = 0; at + 8 <= bytes.length; at += size) {
    size = bytes.readUInt32LE(at + 4);
    if (size < 8 || at + size > bytes.length) {
      throw new ScanError(`AndroidManifest.xml: a bad chunk at byte ${at}`);
    }
    doc = readChunk(bytes.subarray(at, at + size), doc);
  }
  return doc.elements;
}

const NOT_PROTOBUF = 'the AAB manifest is not valid protobuf';

/** A varint's low 32 bits (all this reader needs: tags, lengths, uint32, int32, bool). */
function readVarint(bytes, at) {
  let value = 0n;
  for (let index = at; index < bytes.length && index < at + 10; index += 1) {
    value |= BigInt(bytes[index] & 0x7f) << BigInt(7 * (index - at));
    if ((bytes[index] & 0x80) === 0) return [Number(BigInt.asUintN(32, value)), index + 1];
  }
  throw new ScanError(`${NOT_PROTOBUF} (a varint runs off)`);
}

function protoValue(bytes, at, wire) {
  if (wire === 0) {
    const [value, next] = readVarint(bytes, at);
    return { value, next };
  }
  if (wire === 2) {
    const [length, from] = readVarint(bytes, at);
    return { bytes: bytes.subarray(from, from + length), next: from + length };
  }
  if (wire === 1 || wire === 5) return { next: at + (wire === 1 ? 8 : 4) };
  throw new ScanError(`${NOT_PROTOBUF} (wire type ${wire})`);
}

/**
 * One protobuf message's fields in order: varints as numbers, length-delimited fields as bytes.
 * @returns {{ no: number, value?: number, bytes?: Buffer }[]}
 */
export function protoFields(bytes) {
  const fields = [];
  for (let at = 0; at < bytes.length;) {
    const [key, from] = readVarint(bytes, at);
    const { next, ...field } = protoValue(bytes, from, key & 7);
    if (next > bytes.length) throw new ScanError(`${NOT_PROTOBUF} (a field runs off)`);
    fields.push({ no: key >>> 3, ...field });
    at = next;
  }
  return fields;
}

const fieldOf = (fields, no) => fields.find((field) => field.no === no);
const textOf = (fields, no) => fieldOf(fields, no)?.bytes?.toString('utf8') ?? '';

/** An Item's value: a reference, a boolean or an int; a string Item leaves the attribute's text. */
function itemValue(bytes) {
  const fields = protoFields(bytes);
  const ref = fieldOf(fields, 1)?.bytes;
  if (ref) return { ref: fieldOf(protoFields(ref), 2)?.value ?? 0 };
  const prim = protoFields(fieldOf(fields, 7)?.bytes ?? Buffer.alloc(0));
  const boolean = fieldOf(prim, 8);
  if (boolean) return boolean.value !== 0;
  const int = fieldOf(prim, 6) ?? fieldOf(prim, 7);
  return int ? int.value | 0 : undefined;
}

function protoAttr(bytes) {
  const fields = protoFields(bytes);
  const item = fieldOf(fields, 6)?.bytes;
  const [ns, name, id] = [textOf(fields, 1), textOf(fields, 2), fieldOf(fields, 5)?.value ?? 0];
  return { ns, name, id, value: (item && itemValue(item)) ?? textOf(fields, 3) };
}

/** aapt2's proto XmlNode tree's elements, in order. @returns {ReturnType<typeof parseBinaryXml>} */
export function parseProtoXml(bytes) {
  const walk = (node, depth) => {
    const element = fieldOf(protoFields(node), 1)?.bytes;
    if (!element) return [];
    const fields = protoFields(element);
    const attrs = fields.filter((field) => field.no === 4).map((field) => protoAttr(field.bytes));
    const children = fields.filter((field) => field.no === 5);
    const self = { name: textOf(fields, 3), depth, attrs };
    return [self, ...children.flatMap((child) => walk(child.bytes, depth + 1))];
  };
  const elements = walk(bytes, 0);
  if (elements.length === 0) throw new ScanError('the AAB manifest holds no element');
  return elements;
}

const USES = new Set(['uses-permission', 'uses-permission-sdk-23', 'uses-permission-sdk-m']);

/** An attribute by resource id or name: an android: one when `id` is given, else a bare one. */
export function attrOf(element, name, id) {
  return element?.attrs.find((attr) =>
    id === undefined
      ? attr.name === name && attr.ns === ''
      : attr.id === id || (attr.name === name && attr.ns === ANDROID_NS),
  );
}

const nameOf = (element) => String(attrOf(element, 'name', ATTR.name)?.value ?? '');

function readManifest(elements) {
  if (elements[0]?.name !== 'manifest') throw new ScanError('the root is not <manifest>');
  const top = elements.filter((element) => element.depth === 1);
  const named = (name) => top.find((element) => element.name === name);
  return {
    package: String(attrOf(elements[0], 'package')?.value ?? ''),
    uses: [...new Set(top.filter((element) => USES.has(element.name)).map(nameOf))].sort(),
    defines: top.filter((element) => element.name === 'permission').map(nameOf),
    usesSdk: named('uses-sdk'),
    application: named('application'),
    count: elements.length,
  };
}

// By EI_CLASS: [e_phoff offset, word bytes, e_phentsize offset, e_phnum offset, p_align offset].
const ELF_CLASS = Object.freeze({ 1: [0x1c, 4, 0x2a, 0x2c, 28], 2: [0x20, 8, 0x36, 0x38, 48] });
const word = (head, at, bytes) =>
  bytes === 4 ? head.readUInt32LE(at) : Number(head.readBigUInt64LE(at));

/** An ELF's word size and its PT_LOAD segments' smallest p_align, from its first bytes; or why not. */
export function elfInfo(head) {
  if (head.length < 52 || head.readUInt32BE(0) !== 0x7f454c46) return { error: 'not an ELF file' };
  const shape = ELF_CLASS[head[4]];
  if (!shape || head[5] !== 1) return { error: 'not a little-endian 32- or 64-bit ELF' };
  const [phoffAt, bytes, sizeAt, countAt, alignAt] = shape;
  const phoff = word(head, phoffAt, bytes);
  const [size, count] = [head.readUInt16LE(sizeAt), head.readUInt16LE(countAt)];
  if (phoff + size * count > head.length) return { error: 'program headers past its first 64 KiB' };
  const aligns = Array.from({ length: count }, (_, i) => phoff + i * size)
    .filter((at) => head.readUInt32LE(at) === 1)
    .map((at) => word(head, at + alignAt, bytes));
  if (aligns.length === 0) return { error: 'no PT_LOAD segment' };
  return { bits: bytes * 8, minAlign: Math.min(...aligns) };
}

const check = (name, ok, summary, details = []) => ({ name, ok, summary, details });
const rowsCheck = (name, rows, details = []) =>
  check(
    name,
    rows.every((row) => row.ok),
    rows.map((row) => row.line).join('; '),
    details,
  );
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

function permissionLists(file) {
  const policy = readJson(file);
  const listed = (list) => {
    if (!Array.isArray(list) || !list.every((p) => typeof p?.name === 'string')) {
      throw new ScanError(`${file}: allowed and denied must be lists of { name, why }`);
    }
    return new Map(list.map((p) => [p.name, String(p.why ?? '')]));
  };
  return { allowed: listed(policy.allowed), denied: listed(policy.denied) };
}

const buildProps = (expo) =>
  (expo.plugins ?? []).find((p) => Array.isArray(p) && p[0] === 'expo-build-properties')?.[1] ?? {};

/**
 * What app.json and android-permissions.json expect of the build.
 * @returns {{ package: string, targetSdk: number, allowed: Map<string, string>, denied: Map<string, string> }}
 */
export function loadExpectations(appJson = APP_JSON_PATH, permissions = PERMISSIONS_PATH) {
  const expo = readJson(appJson).expo ?? {};
  const targetSdk = buildProps(expo).android?.targetSdkVersion;
  const pkg = expo.android?.package;
  if (typeof pkg !== 'string' || !Number.isInteger(targetSdk)) {
    throw new ScanError(`${appJson}: no android.package or expo-build-properties targetSdkVersion`);
  }
  return { package: pkg, targetSdk, ...permissionLists(permissions) };
}

const UNLISTED =
  'not on the allowed list: block it in app.json or add it to android-permissions.json with its reason';
const OWN = "the app's own (defined in this manifest)";

/** Each used permission's standing: allowed, denied (with why), the app's own, or unlisted. */
export function evaluatePermissions(manifest, expected) {
  const own = new Set(manifest.defines.filter((name) => name.startsWith(`${manifest.package}.`)));
  return manifest.uses.map((name) => {
    const why = expected.denied.get(name);
    if (why !== undefined) return { name, ok: false, line: `denied: ${why}` };
    if (expected.allowed.has(name)) return { name, ok: true, line: 'allowed' };
    return own.has(name) ? { name, ok: true, line: OWN } : { name, ok: false, line: UNLISTED };
  });
}

function permissionsCheck(manifest, expected) {
  const rows = evaluatePermissions(manifest, expected);
  const failed = rows.filter((row) => !row.ok).length;
  const own = rows.filter((row) => row.line === OWN).length;
  const summary = failed
    ? `${failed} of ${rows.length} permissions`
    : `${rows.length} permissions: ${rows.length - own} on the allowed list, ${own} the app's own`;
  const lines = rows.map((row) => `${row.name}: ${row.line}`);
  return check('permissions', !failed, summary, lines);
}

function equals(name, actual, want) {
  return check(name, actual === want, `${actual}${actual === want ? '' : `, app.json: ${want}`}`);
}

function targetSdkCheck(manifest, expected) {
  const raw = attrOf(manifest.usesSdk, 'targetSdkVersion', ATTR.targetSdkVersion)?.value;
  if (raw === undefined) return check('targetSdk', false, 'no <uses-sdk android:targetSdkVersion>');
  const digits = typeof raw === 'string' && /^\d+$/.test(raw);
  const value = typeof raw === 'number' ? raw : digits ? Number(raw) : JSON.stringify(raw);
  return equals('targetSdk', value, expected.targetSdk);
}

const shown = (value) =>
  typeof value === 'object' && value !== null && 'ref' in value
    ? `a resource reference (@0x${value.ref.toString(16)}): read it by hand`
    : JSON.stringify(value);

/** One <application> flag: `want` is the value that passes; `unset` says whether missing passes. */
function flagRow(application, name, want, unset) {
  const attr = attrOf(application, name, ATTR[name]);
  const unsetLine = `android:${name} not set${unset ? '' : " (Android's default: true)"}`;
  if (attr === undefined) return { ok: unset, line: unsetLine };
  const value = ['true', 'false'].includes(attr.value) ? attr.value === 'true' : attr.value;
  return { ok: value === want, line: `android:${name} ${value === want ? want : shown(value)}` };
}

function applicationCheck(application) {
  if (!application) return check('application', false, 'no <application> element');
  const nsc = attrOf(application, 'networkSecurityConfig', ATTR.networkSecurityConfig);
  const rows = [
    flagRow(application, 'debuggable', false, true),
    flagRow(application, 'usesCleartextTraffic', false, true),
    flagRow(application, 'allowBackup', false, false),
    nsc === undefined
      ? { ok: true, line: 'no android:networkSecurityConfig' }
      : { ok: false, line: 'android:networkSecurityConfig set: read the file it names by hand' },
  ];
  return rowsCheck('application', rows);
}

/** What is wrong with one library for 16 KB pages, if anything (32-bit ones are not judged). */
function libProblem({ entry, bits, minAlign, error }, stored) {
  if (error !== undefined) return error;
  if (bits !== 64) return undefined;
  if (minAlign < PAGE_BYTES) return `a PT_LOAD p_align of ${minAlign}, under ${PAGE_BYTES}`;
  return stored && entry.dataOffset % PAGE_BYTES !== 0
    ? `stored at file offset ${entry.dataOffset}, not a multiple of ${PAGE_BYTES}`
    : undefined;
}

const abisOf = (rows) => [...new Set(rows.map((row) => row.abi))].join(', ');
const smallest = (rows) => Math.min(...rows.map((row) => row.minAlign));

function pagesCheck(libs, kind) {
  const rows = libs.map((lib) => {
    const stored = kind === 'APK' && lib.entry.method === 0;
    return { ...lib, stored, problem: libProblem(lib, stored) };
  });
  const [wide, narrow] = [64, 32].map((bits) => rows.filter((row) => row.bits === bits));
  const failed = rows.filter((row) => row.problem !== undefined);
  const details = failed.map((row) => `${row.entry.name}: ${row.problem}`);
  const note = `32-bit, reported not required: ${narrow.length} in ${abisOf(narrow)}, smallest p_align ${smallest(narrow)}`;
  const all = narrow.length === 0 ? details : [...details, note];
  if (wide.length === 0) return check('16 KB pages', false, 'no 64-bit library to prove', all);
  const stored = wide.filter((row) => row.stored).length;
  const offsets =
    kind === 'APK'
      ? `${stored} stored (offsets checked), ${wide.length - stored} compressed`
      : 'zip offsets not judged in an AAB (bundletool aligns the APKs it makes)';
  const summary = `${wide.length} 64-bit libraries (${abisOf(wide)}), smallest p_align ${smallest(wide)}; ${offsets}`;
  return check('16 KB pages', failed.length === 0, summary, all);
}

const EXPECTED_NOTE = "expected with push (google-services.json); not a secret by Google's docs";

function secretsCheck(results) {
  const expected = new Set(EXPECTED_SHAPES.map((shape) => shape.name));
  const rows = results.flatMap(({ entry, secrets }) => secrets.map((name) => ({ entry, name })));
  const found = rows.filter((row) => !expected.has(row.name));
  const info = rows.filter((row) => expected.has(row.name));
  const megabytes = (results.reduce((sum, { entry }) => sum + entry.size, 0) / 1048576).toFixed(1);
  const details = [
    ...found.map(({ entry, name }) => `${entry.name}: looks like ${name}`),
    ...info.map(({ entry, name }) => `info: ${entry.name}: ${name}: ${EXPECTED_NOTE}`),
  ];
  const summary = found.length
    ? `${found.length} finding(s); values not shown`
    : `none in ${results.length} entries (${megabytes} MB inflated)`;
  return check('secrets', found.length === 0, summary, details);
}

const NOT_GIVEN = 'not checked: give --server-url and --publishable-key';

function valuesCheck(bundle, where, values) {
  if (bundle === undefined) return check('build values', false, `no ${where.bundle}`);
  const rows = Object.entries(values).map(([name, value]) => {
    if (value === undefined) return { ok: false, line: `${name} ${NOT_GIVEN}` };
    const ok = bundle.includes(name);
    return { ok, line: `${name} ${ok ? 'present' : `not in ${where.bundle}`}` };
  });
  const shapes = bundle.filter((name) => name.endsWith(' shape'));
  const info =
    values['publishable key'] === undefined && shapes.length > 0
      ? [`info, shape only: ${shapes.join(', ')} seen in the bundle`]
      : [];
  return rowsCheck('build values', rows, info);
}

const FLAGS = Object.freeze({
  '--server-url': 'server URL',
  '--publishable-key': 'publishable key',
});
// Each build value: its variable, its shape, and what a value of another shape is told.
const VALUES = Object.freeze({
  'server URL': ['EXPO_PUBLIC_SERVER_URL', /^https:\/\/[^\s/]+/, 'must be an https address'],
  'publishable key': ['EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY', /^pk_(live|test)_\S+$/, 'must be pk_'],
});

/** The flags' values and the rest of the arguments; a flag without a value is a usage error. */
function splitFlags(argv) {
  const flagAt = argv.flatMap((arg, index) => (FLAGS[arg] === undefined ? [] : [index]));
  const given = Object.fromEntries(
    flagAt.map((index) => {
      const value = argv[index + 1];
      if (value === undefined || value.startsWith('-')) throw new ScanError(USAGE);
      return [FLAGS[argv[index]], value];
    }),
  );
  const taken = new Set(flagAt.flatMap((index) => [index, index + 1]));
  return { given, rest: argv.filter((_, index) => !taken.has(index)) };
}

/** One build value: the flag's, else the environment's (blank = not given); checked for shape. */
function valueOf(key, given, env) {
  const [variable, shape, message] = VALUES[key];
  const raw = [given[key], env[variable]].find((v) => typeof v === 'string' && v.trim() !== '');
  if (raw === undefined) return [undefined, `${key} not given`];
  const value = key === 'server URL' ? raw.trim().replace(/\/+$/, '') : raw.trim();
  if (!shape.test(value)) throw new ScanError(`the ${key} ${message}`);
  return [value, `${key} from ${given[key] === undefined ? variable : 'the flag'}`];
}

/** @returns {{ target: string, help: boolean, values: Record<string, string | undefined>, from: string }} */
export function parseArgs(argv, env = {}) {
  if (argv.includes('-h') || argv.includes('--help')) {
    return { target: '', help: true, values: {}, from: '' };
  }
  const { given, rest } = splitFlags(argv);
  if (rest.length !== 1 || rest[0].startsWith('-')) throw new ScanError(USAGE);
  const read = Object.keys(VALUES).map((key) => [key, ...valueOf(key, given, env)]);
  const values = Object.fromEntries(read.map(([key, value]) => [key, value]));
  return { target: rest[0], help: false, values, from: read.map((row) => row[2]).join(', ') };
}

function layoutOf(entries) {
  const names = new Set(entries.map((entry) => entry.name));
  const found = LAYOUTS.find((candidate) => names.has(candidate.manifest));
  if (found === undefined) throw new ScanError('no AndroidManifest.xml: not an APK or an AAB');
  return found;
}

async function scan(args, io) {
  if (!fs.existsSync(args.target)) throw new ScanError(`${args.target} does not exist`);
  const expected = loadExpectations(io.appJson, io.permissions);
  const entries = listEntries(args.target).filter((entry) => !entry.name.endsWith('/'));
  const where = layoutOf(entries);
  const apk = where.kind === 'APK';
  io.out(`${path.basename(args.target)}: ${where.kind}, ${entries.length} entries; ${args.from}`);
  const results = [];
  for (const entry of entries)
    results.push(await readEntry(args.target, entry, where, args.values));
  const bytes = results.find((result) => result.manifest)?.manifest;
  const manifest = readManifest(apk ? parseBinaryXml(bytes) : parseProtoXml(bytes));
  const libs = results.filter((result) => result.lib).map(({ entry, lib }) => ({ entry, ...lib }));
  const format = apk ? 'Android binary XML' : "aapt2's protobuf XML";
  return [
    check('manifest', true, `${where.manifest}, ${format}, ${manifest.count} elements`),
    permissionsCheck(manifest, expected),
    equals('package', manifest.package, expected.package),
    targetSdkCheck(manifest, expected),
    applicationCheck(manifest.application),
    pagesCheck(libs, where.kind),
    secretsCheck(results),
    valuesCheck(results.find((result) => result.bundle)?.bundle, where, args.values),
  ];
}

function report(checks, io) {
  checks.forEach(({ name, ok, summary, details }) => {
    io.out(`${name}: ${ok ? 'PASS' : 'FAIL'} ${summary}`);
    details.forEach((line) => io.out(`  ${line}`));
  });
  const failed = checks.filter((item) => !item.ok).map((item) => item.name);
  if (failed.length === 0) {
    io.out('PASS: every check passed.');
    return 0;
  }
  io.err(`FAIL: ${failed.length} check(s) failed: ${failed.join(', ')}.`);
  return 1;
}

/**
 * The command: the exit code for the given arguments (0 PASS, 1 FAIL, 2 could not scan).
 * @param {readonly string[]} argv
 * @param {{ out: (line: string) => void, err: (line: string) => void, env?: Record<string, string | undefined>, appJson?: string, permissions?: string }} [io]
 * @returns {Promise<number>}
 */
export async function run(argv, io = defaultIo()) {
  try {
    const args = parseArgs(argv, io.env ?? {});
    if (args.help) {
      io.out(USAGE);
      return 0;
    }
    return report(await scan(args, io), io);
  } catch (error) {
    io.err(`error: ${error instanceof Error ? error.message : String(error)}`);
    return 2;
  }
}

function defaultIo() {
  return {
    out: (line) => process.stdout.write(`${line}\n`),
    err: (line) => process.stderr.write(`${line}\n`),
    env: process.env,
  };
}

// Node runs the main module from its real path, so compare real paths (a symlinked checkout).
const entry = process.argv[1] && fs.existsSync(process.argv[1]) ? process.argv[1] : undefined;
if (entry && pathToFileURL(fs.realpathSync(entry)).href === import.meta.url) {
  process.exitCode = await run(process.argv.slice(2));
}
