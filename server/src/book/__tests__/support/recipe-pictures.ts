// Recipe pictures' folders made here for the tests: small JPEG bytes in a folder of the system's
// temporary files, gone with `remove`. No picture is in the repository.

import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { jpeg } from '../../../moves/__tests__/pictures.js';

/** A comment segment: it makes two pictures of one size differ, and gives one its weight. */
function comment(data: Buffer): Buffer {
  const head = Buffer.from([0xff, 0xfe, 0, 0]);
  head.writeUInt16BE(data.length + 2, 2);
  return Buffer.concat([head, data]);
}

/** A JPEG of the size that says `tag`, with at least `padding` bytes more. */
export function taggedJpeg(width: number, height: number, tag: string, padding = 0): Buffer {
  const plain = jpeg(width, height);
  const filler = Array.from({ length: Math.ceil(padding / 60_000) }, () => comment(Buffer.alloc(60_000)));
  return Buffer.concat([plain.subarray(0, 2), comment(Buffer.from(tag)), ...filler, plain.subarray(2)]);
}

export const largeOf = (id: string): Buffer => taggedJpeg(1200, 675, `large ${id}`);
export const smallOf = (id: string): Buffer => taggedJpeg(240, 240, `small ${id}`);
export const hashOf = (bytes: Buffer): string => createHash('sha256').update(bytes).digest('hex').slice(0, 32);

export const entryOf = (id: string): Readonly<{ id: string; alt: string; model: string }> => ({ id, alt: `A plate of ${id}`, model: 'a-test-model' });

export type Folder = Readonly<{ dir: string; remove: () => void }>;

/** A folder with the list and the files; `list` is written as it is when it is a string. */
export function folderOf(list: unknown, files: Readonly<Record<string, Buffer>> = {}): Folder {
  const dir = mkdtempSync(join(tmpdir(), 'recipe-pictures-'));
  writeFileSync(join(dir, 'pictures.json'), typeof list === 'string' ? list : JSON.stringify(list));
  for (const [name, bytes] of Object.entries(files)) writeFileSync(join(dir, name), bytes);
  return { dir: `${dir}/`, remove: () => rmSync(dir, { recursive: true, force: true }) };
}

/** A folder that is right for every id. */
export function goodFolder(ids: readonly string[]): Folder {
  const files = ids.flatMap((id) => [[`${id}.large.jpg`, largeOf(id)] as const, [`${id}.small.jpg`, smallOf(id)] as const]);
  return folderOf(ids.map(entryOf), Object.fromEntries(files));
}
