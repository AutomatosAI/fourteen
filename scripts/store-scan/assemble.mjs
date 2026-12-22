// The copy the scanner reads: only what ships in the app (settings.json `ships`), with the two
// native projects `expo prebuild` has just made. The rest of the repository is left out on purpose:
//
// - Tests, documents and the server are not in the app, and the scanner takes any mention as
//   proof: a test that says "delete account" would stand for a deletion screen that is not there.
// - app.json is the recipe. The native projects are what was made of it, and they are what is read.
//
// Three things in the copy are changed so that it says what the built app says:
//
// - A permission the app takes out (`tools:node="remove"`, from app.json's blockedPermissions) is
//   not one it asks for. Some of the scanner's rules read its line as a request, so the line goes.
//   The built file is still checked for it: scripts/release/scan-apk.mjs reads the merged manifest.
// - React Native's own packages are named com.facebook.react, and its image library's
//   com.facebook.fresco. The scanner reads com.facebook as the Facebook SDK, so those two names are
//   crossed out of the Android project. Any other com.facebook is still found.
// - The words a waiver accepts are crossed out (waivers.mjs says why), each letter and digit an x.
//
// Every line keeps its number, so a finding's place is the place in the repository.

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/** Never in the app, wherever it is met: installed packages, tests and build output. */
const NEVER_SHIPS = ['node_modules', '__tests__', '__fixtures__', 'Pods', 'build', '.gradle'];
/** Android's own folders for a debug build. Prebuild makes them; a release build has nothing of them. */
const DEBUG_ONLY = ['android/app/src/debug', 'android/app/src/debugOptimized'];
const TEST_FILE = /\.(test|spec)\.[cm]?[jt]sx?$/;
const MANIFEST = 'android/app/src/main/AndroidManifest.xml';
const TAKEN_OUT = /<uses-permission\b[^>]*\btools:node="remove"[^>]*>/g;
/** React Native and its image library: named com.facebook, and not the Facebook SDK. */
const REACT_NATIVE = /\bcom\.facebook\.(?:react|fresco)\b/g;
const ANDROID_TEXT = /\.(?:gradle|kts?|java|pro|properties|xml)$/;

const crossedOut = (text) => text.replace(/[\p{L}\p{N}]/gu, 'x');

function ships(root, leavesOut) {
  const never = [...DEBUG_ONLY, ...leavesOut];
  return (source) => {
    const name = path.basename(source);
    return (
      !NEVER_SHIPS.includes(name) &&
      !TEST_FILE.test(name) &&
      !never.includes(path.relative(root, source))
    );
  };
}

/** Takes the refused permissions out of the copy's manifest; how many there were. */
function dropRefused(out) {
  const manifest = path.join(out, MANIFEST);
  if (!existsSync(manifest)) return 0;
  const before = readFileSync(manifest, 'utf8');
  writeFileSync(
    manifest,
    before.replace(TAKEN_OUT, (line) => line.replace(/[^\n]/g, '')),
  );
  return before.match(TAKEN_OUT)?.length ?? 0;
}

/** Crosses React Native's own names out of the copy's Android project. */
function crossOutReactNative(out) {
  const android = path.join(out, 'android');
  if (!existsSync(android)) return;
  const texts = readdirSync(android, { recursive: true, withFileTypes: true }).filter(
    (entry) => entry.isFile() && ANDROID_TEXT.test(entry.name),
  );
  for (const { parentPath, name } of texts) {
    const file = path.join(parentPath, name);
    const before = readFileSync(file, 'utf8');
    writeFileSync(
      file,
      before.replace(REACT_NATIVE, (text) => crossedOut(text)),
    );
  }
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
  const refused = dropRefused(out);
  crossOutReactNative(out);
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
      ...(refused === 0 ? [] : [`${refused} Android permissions the app refuses`]),
    ],
  };
}

/**
 * Crosses each accepted text out of the copy at `out`.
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
