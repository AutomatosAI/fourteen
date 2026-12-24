// Reads a built Fourteen.app and says whether the Apple Watch app in it is where Apple wants it and
// agrees with it: the watch app in Watch/, its face inside the watch app and not inside the iPhone
// app, every id under the iPhone app's, one version and one build number in all four, and the watch's
// own background modes and Health sentences. App Store Connect refuses an upload that has one of these
// wrong, after the build is paid for.
//
//   node scripts/check-watch-app.mjs <path/to/Fourteen.app> [--build <the number each must carry>]
//
// Exit 0: every line is right. Exit 1: one is not, or a bundle is missing. macOS only (plutil).

import { spawnSync } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

const APP_ID = 'com.automatos.fourteen';
const WATCH = 'Watch/FourteenWatch.app';

/** Each bundle the iPhone app holds: where it is, and the id it must have. */
export const BUNDLES = Object.freeze({
  app: { at: '', id: APP_ID },
  widget: { at: 'PlugIns/FourteenWidgets.appex', id: `${APP_ID}.widget` },
  watch: { at: WATCH, id: `${APP_ID}.watchkitapp` },
  face: {
    at: `${WATCH}/PlugIns/FourteenWatchWidgets.appex`,
    id: `${APP_ID}.watchkitapp.widgets`,
  },
});

const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const VERSION_KEYS = ['CFBundleShortVersionString', 'CFBundleVersion'];

function wrong(name, plist, key, wanted) {
  if (same(plist[key], wanted)) return [];
  return [`${name}: ${key} is ${JSON.stringify(plist[key])}, not ${JSON.stringify(wanted)}`];
}

/**
 * What is wrong with the four Info.plists; empty when nothing is.
 * @param {Record<keyof typeof BUNDLES, Record<string, unknown>>} plists
 * @param {string} [build] the build number each must carry
 * @returns {readonly string[]}
 */
export function problems(plists, build) {
  const { app, watch } = plists;
  const sentences = ['NSHealthShareUsageDescription', 'NSHealthUpdateUsageDescription'];
  return [
    ...Object.entries(BUNDLES).flatMap(([name, { id }]) => [
      ...wrong(name, plists[name], 'CFBundleIdentifier', id),
      ...VERSION_KEYS.flatMap((key) => wrong(name, plists[name], key, app[key])),
    ]),
    ...(build === undefined ? [] : wrong('app', app, 'CFBundleVersion', build)),
    ...wrong('app', app, 'UIDeviceFamily', [1, 2]),
    ...wrong('watch', watch, 'WKCompanionAppBundleIdentifier', APP_ID),
    ...wrong('watch', watch, 'WKApplication', true),
    ...wrong('watch', watch, 'WKBackgroundModes', ['workout-processing']),
    ...wrong('watch', watch, 'UIBackgroundModes', ['audio']),
    ...['watch', 'face'].flatMap((name) => wrong(name, plists[name], 'MinimumOSVersion', '10.0')),
    ...sentences
      .filter((key) => typeof watch[key] !== 'string' || watch[key].trim() === '')
      .map((key) => `watch: no ${key}`),
  ];
}

function readPlist(bundle) {
  const file = path.join(bundle, 'Info.plist');
  const result = spawnSync('plutil', ['-convert', 'json', '-o', '-', file], { encoding: 'utf8' });
  if (result.error) throw new Error('plutil is not on this machine (it ships with macOS)');
  if (result.status !== 0) throw new Error(`${file}: ${(result.stdout + result.stderr).trim()}`);
  return JSON.parse(result.stdout);
}

function main([target, flag, build]) {
  if (!target || (flag !== undefined && (flag !== '--build' || !build))) {
    throw new Error('usage: node scripts/check-watch-app.mjs <Fourteen.app> [--build <number>]');
  }
  const plists = Object.fromEntries(
    Object.entries(BUNDLES).map(([name, { at }]) => [name, readPlist(path.join(target, at))]),
  );
  for (const [name, plist] of Object.entries(plists)) {
    const version = VERSION_KEYS.map((key) => plist[key]).join(' build ');
    process.stdout.write(`${name}: ${plist.CFBundleIdentifier} ${version}\n`);
  }
  const found = problems(plists, build);
  found.forEach((line) => process.stderr.write(`FAIL: ${line}\n`));
  if (found.length === 0) process.stdout.write('PASS: the watch app agrees with the iPhone app.\n');
  return found.length === 0 ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`FAIL: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}
