// The store scan: this app read against the App Store's and Google Play's rules, before a person
// sends a build in (docs/release/store-scan.md). CI runs it on the two native projects it has just
// made (.github/workflows/store-scan.yml).
//
//   node scripts/store-scan/scan.mjs --scanner <checkout of app-store-compliance> [--work <folder>]
//
// It copies what ships (assemble.mjs), runs the scanner's fleet sweep over the copy, and judges the
// answer by our own bar (judge.mjs) and our own list of what was accepted (waivers.mjs). The
// scanner is somebody else's work at one commit, never copied into this repository. It only reads:
// nothing here installs its hook, and nothing is sent anywhere.
//
// The sweep's Ruling Register is off (--no-register): it asks the owner to vouch for legal points
// that no scan can see, which belongs to the check before a submission, not to every change.
//
// Exit 0 pass, 1 something to answer, 2 the scan could not run.

import { spawnSync } from 'node:child_process';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { assemble, takeOut } from './assemble.mjs';
import { judge, verdictLines } from './judge.mjs';
import { isClaim, readWaivers } from './waivers.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..', '..');
/** The scanner takes seconds on GitHub's machines and minutes on a busy one. */
const TIMEOUT_SECONDS = 1200;

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

function parseArgs(argv) {
  const value = (flag) => (argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : undefined);
  const scanner = value('--scanner');
  if (!scanner || !existsSync(path.join(scanner, 'scripts', 'fleet-sweep.py'))) {
    throw new Error('--scanner <folder> must be a checkout of app-store-compliance');
  }
  const base = path.resolve(value('--work') ?? os.tmpdir());
  mkdirSync(base, { recursive: true });
  // A new folder for every run: what an earlier run left is never read as this one's answer.
  return { scanner: path.resolve(scanner), work: mkdtempSync(path.join(base, 'store-scan-')) };
}

/**
 * The parser the scanner reads TypeScript with, from this repository's own install. The scanner
 * refuses one inside the folder it scans, whose code it must not run; the copy holds no packages.
 */
function parserFolder() {
  const require = createRequire(import.meta.url);
  return path.dirname(require.resolve('@babel/parser/package.json'));
}

function sweep({ scanner, work, app, copy, platforms }) {
  const [fleet, json, report] = ['fleet.json', 'sweep.json', 'report.txt'].map((name) =>
    path.join(work, name),
  );
  writeFileSync(
    fleet,
    JSON.stringify({ fleet_name: app, apps: [{ name: app, path: copy, platforms }] }),
  );
  const args = [path.join(scanner, 'scripts', 'fleet-sweep.py'), fleet, '--json', json];
  const ran = spawnSync('python3', [...args, '--no-register', '--timeout', `${TIMEOUT_SECONDS}`], {
    encoding: 'utf8',
    env: {
      ...process.env,
      BABEL_PARSER_DIR: parserFolder(),
      FLEET_SWEEP_GUARD: path.join(HERE, 'guard.sh'),
      STORE_SCAN_GUARD: path.join(scanner, 'agent-os/hooks/app-store-compliance-guard.sh'),
      STORE_SCAN_REPORT: report,
    },
  });
  if (!existsSync(json)) throw new Error(`the sweep gave no answer: ${ran.stderr || ran.error}`);
  return {
    scanned: readJson(json).apps[0],
    report: existsSync(report) ? readFileSync(report, 'utf8') : '',
  };
}

/** The scan from end to end: the exit code, its lines written to `out`. */
export function run(argv, out = (line) => process.stdout.write(`${line}\n`)) {
  const { scanner, work } = parseArgs(argv);
  const settings = readJson(path.join(HERE, 'settings.json'));
  const today = new Date().toISOString().slice(0, 10);
  const { waivers: written } = readJson(path.join(HERE, 'waivers.json'));
  const waivers = readWaivers({ root: ROOT, waivers: written });
  const copy = path.join(work, 'app');
  const assembled = assemble({ root: ROOT, out: copy, settings });
  const gone = takeOut({ out: copy, waivers: waivers.usable.filter((item) => !isClaim(item)) });
  const { app, platforms } = settings;
  const { scanned, report } = sweep({ scanner, work, app, copy, platforms });
  const verdict = judge({
    scanned,
    report,
    platforms,
    waivers: waivers.usable,
    problems: [...assembled.problems, ...waivers.problems, ...gone],
    today,
  });
  const version = readFileSync(path.join(scanner, 'VERSION'), 'utf8').trim();
  const lines = verdictLines({
    app,
    scanner: version,
    verdict,
    notScanned: assembled.notScanned,
  });
  out(`${report}\n${lines.join('\n')}`);
  const summary = process.env.GITHUB_STEP_SUMMARY;
  if (summary) appendFileSync(summary, `${lines.join('\n')}\n`);
  return verdict.ok ? 0 : 1;
}

// Node runs the main module from its real path, so compare real paths (a symlinked checkout).
function invokedDirectly() {
  const entry = process.argv[1];
  return (
    entry !== undefined &&
    existsSync(entry) &&
    pathToFileURL(realpathSync(entry)).href === import.meta.url
  );
}

if (invokedDirectly()) {
  try {
    process.exitCode = run(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`error: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 2;
  }
}
