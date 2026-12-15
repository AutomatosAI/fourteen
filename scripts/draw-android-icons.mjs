// Draws Android's two one-colour icons from the brand mark: the crown's lit dots in
// docs/design/vectors/crown-dot-board-dark.svg, white on transparent, with no other art.
//
//   assets/brand/notification-icon.png   96x96: the small icon in the status bar and on each
//                                        notification. Android draws only its alpha, so it must be
//                                        a silhouette; a full-colour icon shows as a grey square.
//   assets/brand/adaptive-monochrome.png 1024x1024: the adaptive icon's monochrome layer, which
//                                        Android 13 and later tint for themed icons. The crown sits
//                                        at the foreground's scale (740 of 1024, assets/brand/SOURCES.md)
//                                        so it lands in the same place inside the safe zone.
//
//   node scripts/draw-android-icons.mjs
//
// Node's own modules only: the dots are circles, each pixel is covered by 4x4 samples, and the PNG
// is written with zlib. The same input gives the same bytes on every machine.

import { Buffer } from 'node:buffer';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = 'docs/design/vectors/crown-dot-board-dark.svg';
const VIEW_BOX = 100;
const SAMPLES = 4;

/** Each output: its file, its size, and how much of it the 100-unit board covers. */
export const OUTPUTS = Object.freeze([
  { file: 'assets/brand/notification-icon.png', size: 96, art: 88 },
  { file: 'assets/brand/adaptive-monochrome.png', size: 1024, art: 740 },
]);

/** The lit dots of the board: every circle inside the `lit-dots` group. */
export function litDots(svg) {
  const group = /<g id="lit-dots">([\s\S]*?)<\/g>/.exec(svg)?.[1];
  if (!group) throw new Error(`${SOURCE}: no lit-dots group`);
  const circle = /<circle cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)"/g;
  return [...group.matchAll(circle)].map(([, cx, cy, r]) => ({
    cx: Number(cx),
    cy: Number(cy),
    r: Number(r),
  }));
}

function coverage(dots, x, y, scale, offset) {
  let inside = 0;
  for (let sy = 0; sy < SAMPLES; sy += 1) {
    for (let sx = 0; sx < SAMPLES; sx += 1) {
      const ux = (x + (sx + 0.5) / SAMPLES - offset) / scale;
      const uy = (y + (sy + 0.5) / SAMPLES - offset) / scale;
      if (dots.some((dot) => (ux - dot.cx) ** 2 + (uy - dot.cy) ** 2 <= dot.r ** 2)) inside += 1;
    }
  }
  return Math.round((inside * 255) / (SAMPLES * SAMPLES));
}

function crc32(bytes) {
  let crc = -1;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ -1) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

/** An 8-bit RGBA PNG of white dots on transparent. */
export function drawPng(dots, size, art) {
  const scale = art / VIEW_BOX;
  const offset = (size - art) / 2;
  const rows = [];
  for (let y = 0; y < size; y += 1) {
    const row = Buffer.alloc(1 + size * 4); // filter byte 0, then RGBA
    for (let x = 0; x < size; x += 1) {
      const alpha = coverage(dots, x, y, scale, offset);
      if (alpha > 0) row.fill(255, 1 + x * 4, 4 + x * 4);
      row[4 + x * 4] = alpha;
    }
    rows.push(row);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.concat(rows), { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dots = litDots(readFileSync(path.join(ROOT, SOURCE), 'utf8'));
  for (const { file, size, art } of OUTPUTS) {
    writeFileSync(path.join(ROOT, file), drawPng(dots, size, art));
    process.stdout.write(`${file}: ${size}x${size}, ${dots.length} dots\n`);
  }
}
