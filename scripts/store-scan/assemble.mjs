// The copy the scanner reads: only what ships in the app (settings.json `ships`), with the two
// native projects `expo prebuild` has just made. The rest of the repository is left out on purpose.
// Tests, documents and the server are not in the app, and the scanner takes any mention as proof:
// a test that says "delete account" would stand for a deletion screen that is not there.
//
// The words a waiver accepts are taken out of the copy here (waivers.mjs says why), each letter
// and digit turned into an x, so every line keeps its number and its length.

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/** Never in the app, wherever it is met: installed packages, tests and build output. */
const NEVER_SHIPS = ['node_modules', '__tests__', '__fixtures__', 'Pods', 'build', '.gradle'];
const TEST_FILE = /\.(test|spec)\.[cm]?[jt]sx?$/;

function ships(root, leavesOut) {
  return (source) => {
    const name = path.basename(source);
    return (
      !NEVER_SHIPS.includes(name) &&
      !TEST_FILE.test(name) &&
      !leavesOut.includes(path.relative(root, source))
    );
  };
}

/**
 * Copies what ships from `root` into `out` (a folder that does not exist yet).
 * @param {{ root: string, out: string, settings: { ships: readonly string[], leaves_out: readonly string[], native: readonly string[] } }} input
 * @returns {{ problems: readonly string[], notScanned: readonly string[] }}
 */
export function assemble({ root, out, settings }) {
  mkdirSync(out, { recursive: true });
  const present = settings.ships.filter((entry) => existsSync(path.join(root, entry)));
  for (const entry of present) {
    cpSync(path.join(root, entry), path.join(out, entry), {
      recursive: true,
      filter: ships(root, settings.leaves_out),
    });
  }
  const missing = settings.ships.filter((entry) => !present.includes(entry));
  const native = settings.native.filter((file) => !existsSync(path.join(out, file)));
  return {
    problems: [
      ...missing.map((entry) => `${entry} is in settings.json and not in the repository`),
      ...native.map((file) => `${file} is not there: was the native project made (prebuild)?`),
    ],
    notScanned: [
      ...readdirSync(root).filter((entry) => !settings.ships.includes(entry) && entry !== '.git'),
      ...settings.leaves_out,
    ].sort(),
  };
}

const crossedOut = (text) => text.replace(/[\p{L}\p{N}]/gu, 'x');

/**
 * Takes each accepted text out of the copy at `out`.
 * @param {{ out: string, waivers: readonly { finding_id: string, file: string, text: string }[] }} input
 * @returns {readonly string[]} the ones that were not there: their waivers have had their day
 */
export function takeOut({ out, waivers }) {
  return waivers.flatMap(({ finding_id: id, file, text }) => {
    const full = path.join(out, file);
    const before = existsSync(full) ? readFileSync(full, 'utf8') : '';
    if (!before.includes(text)) return [`${id} (${file}): "${text}" is not there any more`];
    writeFileSync(
      full,
      before.replaceAll(text, () => crossedOut(text)),
    );
    return [];
  });
}
