// The store scan's own parts (scripts/store-scan/): what is copied for the scanner, what a waiver
// must say and when it stops standing, and the bar. The scanner itself runs in CI only
// (.github/workflows/store-scan.yml). The last group holds this app's own list: every accepted text
// and every proof is in the repository, so an edit that breaks one is seen here, in seconds, and
// not after a scan of minutes.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { assemble, takeOut } from '../store-scan/assemble.mjs';
import { judge, verdictLines } from '../store-scan/judge.mjs';
import { isDue, proofProblems, readWaivers, shapeProblems } from '../store-scan/waivers.mjs';

const REPO = path.join(__dirname, '..', '..');
const TODAY = '2026-12-22';

const words = {
  finding_id: 'BOTH-PLACEHOLDER',
  severity: 'high',
  file: 'src/auth/strings.ts',
  text: 'you@example.com',
  reason: 'An email hint.',
  reviewed_by: 'A person',
  checked_on: '2026-12-01',
};
const claim = {
  finding_id: 'NO-DELETION',
  severity: 'critical',
  proof: [{ file: 'src/erase.ts', text: 'DELETE' }],
  reason: 'It is in Settings.',
  reviewed_by: 'A person',
  checked_on: '2026-12-01',
};

let root = '';

function write(file: string, text: string): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), text);
}

const read = (file: string): string => readFileSync(path.join(root, file), 'utf8');

beforeEach(() => {
  root = mkdtempSync(path.join(os.tmpdir(), 'store-scan-test-'));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('the copy the scanner reads', () => {
  const settings = {
    ships: ['app.json', 'src', 'ios'],
    leaves_out: ['src/licences.json'],
    native: ['ios/App/Info.plist'],
  };

  it('holds what ships, and no test, document or named exception', () => {
    write('repo/app.json', '{}');
    write('repo/src/a.ts', 'a');
    write('repo/src/a.test.ts', 'delete account');
    write('repo/src/__tests__/b.ts', 'delete account');
    write('repo/src/licences.json', '[]');
    write('repo/ios/App/Info.plist', '<plist/>');
    write('repo/docs/privacy.md', 'delete account');
    const out = path.join(root, 'copy');
    const result = assemble({ root: path.join(root, 'repo'), out, settings });
    expect(result).toEqual({ problems: [], notScanned: ['docs', 'src/licences.json'] });
    const kept = ['app.json', 'src/a.ts', 'ios/App/Info.plist'];
    const left = ['src/a.test.ts', 'src/__tests__', 'src/licences.json', 'docs'];
    expect(kept.filter((file) => !existsSync(path.join(out, file)))).toEqual([]);
    expect(left.filter((file) => existsSync(path.join(out, file)))).toEqual([]);
  });

  it('says so when a native project was not made, or a name in the settings is wrong', () => {
    write('repo/app.json', '{}');
    write('repo/ios/readme.txt', '');
    const { problems } = assemble({
      root: path.join(root, 'repo'),
      out: path.join(root, 'copy'),
      settings,
    });
    expect(problems).toEqual([
      'src is in settings.json and not in the repository',
      expect.stringContaining('ios/App/Info.plist is not there'),
    ]);
  });

  it('loses the permissions the app refuses, and keeps every line in its place', () => {
    const manifest = 'repo/android/app/src/main/AndroidManifest.xml';
    const asked = '<uses-permission android:name="android.permission.CAMERA"/>';
    const refused =
      '<uses-permission android:name="android.permission.READ_CONTACTS" tools:node="remove"/>';
    write('repo/src/a.ts', 'a');
    write(manifest, `<manifest>\n  ${refused}\n  ${asked}\n</manifest>\n`);
    const out = path.join(root, 'copy');
    const { notScanned } = assemble({
      root: path.join(root, 'repo'),
      out,
      settings: { ships: ['src', 'android'], leaves_out: [], native: [] },
    });
    expect(readFileSync(path.join(out, 'android/app/src/main/AndroidManifest.xml'), 'utf8')).toBe(
      `<manifest>\n  \n  ${asked}\n</manifest>\n`,
    );
    expect(notScanned).toContain('1 Android permissions the app refuses');
  });

  it("loses React Native's own names in the Android project, and no other com.facebook", () => {
    const main = 'android/app/src/main/java/App.kt';
    const gradle = 'android/app/build.gradle';
    write(
      `repo/${main}`,
      'import com.facebook.react.ReactHost\nimport com.facebook.appevents.Log\n',
    );
    write(`repo/${gradle}`, 'id "com.facebook.react"\nlibs.fresco // com.facebook.fresco:webp\n');
    write('repo/src/a.ts', "'com.facebook.react'");
    const out = path.join(root, 'copy');
    assemble({
      root: path.join(root, 'repo'),
      out,
      settings: { ships: ['src', 'android'], leaves_out: [], native: [] },
    });
    expect(read(`copy/${main}`)).toBe(
      'import xxx.xxxxxxxx.xxxxx.ReactHost\nimport com.facebook.appevents.Log\n',
    );
    expect(read(`copy/${gradle}`)).toBe(
      'id "xxx.xxxxxxxx.xxxxx"\nlibs.fresco // xxx.xxxxxxxx.xxxxxx:webp\n',
    );
    expect(read('copy/src/a.ts')).toBe("'com.facebook.react'");
  });

  it("leaves out Android's debug folders, and nothing else that is named debug", () => {
    const shipped = ['android/app/src/main/a.xml', 'src/debug/b.ts'];
    const debug = ['android/app/src/debug/c.xml', 'android/app/src/debugOptimized/d.xml'];
    for (const file of [...shipped, ...debug]) write(`repo/${file}`, 'x');
    const out = path.join(root, 'copy');
    assemble({
      root: path.join(root, 'repo'),
      out,
      settings: { ships: ['src', 'android'], leaves_out: [], native: [] },
    });
    expect(shipped.filter((file) => !existsSync(path.join(out, file)))).toEqual([]);
    expect(debug.filter((file) => existsSync(path.join(out, file)))).toEqual([]);
  });

  it('loses the accepted words only: the line, its length and the rest of the file stay', () => {
    write(words.file, "one\nhint: 'you@example.com',\nother: 'me@example.com'\n");
    expect(takeOut({ out: root, waivers: [words] })).toEqual([]);
    expect(read(words.file)).toBe("one\nhint: 'xxx@xxxxxxx.xxx',\nother: 'me@example.com'\n");
  });

  it('says so when the accepted words are not there any more', () => {
    write(words.file, 'nothing');
    expect(takeOut({ out: root, waivers: [words] })).toEqual([
      'BOTH-PLACEHOLDER (src/auth/strings.ts): "you@example.com" is not there any more',
    ]);
  });
});

describe('a waiver', () => {
  it('is usable when it is whole and, for a claim, proven', () => {
    write('src/erase.ts', "method: 'DELETE'");
    expect(readWaivers({ root, waivers: [words, claim] })).toEqual({
      usable: [words, claim],
      problems: [],
    });
  });

  it.each([
    ['no reason', { reason: ' ' }, 'missing reason'],
    ['a medium finding', { severity: 'medium' }, 'severity is critical or high'],
    ['a date that is not one', { checked_on: '2026-13-01' }, 'checked_on is not a YYYY-MM-DD date'],
    ['words with no file', { file: undefined }, 'text needs its file'],
    ['neither words nor a proof', { text: undefined }, 'it needs a text in a file, or a proof'],
  ])('is refused with %s', (_, change, problem) => {
    expect(shapeProblems({ ...words, ...change })).toEqual([expect.stringContaining(problem)]);
  });

  it('is due another look after 180 days, and not before', () => {
    expect(isDue({ checked_on: '2026-06-25' }, TODAY)).toBe(false);
    expect(isDue({ checked_on: '2026-06-24' }, TODAY)).toBe(true);
  });

  it('falls with its proof', () => {
    write('src/erase.ts', 'gone');
    expect(readWaivers({ root, waivers: [claim] })).toEqual({
      usable: [],
      problems: ['NO-DELETION: its proof is gone: src/erase.ts does not hold "DELETE"'],
    });
  });

  it('is refused when a claim is written twice', () => {
    write('src/erase.ts', 'DELETE');
    const { usable, problems } = readWaivers({ root, waivers: [claim, claim] });
    expect(usable).toEqual([]);
    expect(problems).toHaveLength(2);
  });
});

describe('the bar', () => {
  const coverage = { state: 'complete', ios: true, android: true, reason: '' };
  const finding = (id: string, severity: string) => ({
    id,
    severity,
    title: id,
    file: '',
    fix: '',
  });
  const scan = (change: object = {}) => ({
    scanned: { coverage, note: '', findings: [] },
    report: 'Note. ORIENTATION is a manual check.',
    platforms: ['ios', 'android'],
    waivers: [],
    problems: [],
    today: TODAY,
    ...change,
  });
  const found = (...findings: object[]) => ({ scanned: { coverage, note: '', findings } });

  it('passes a clean scan, and one with advice only', () => {
    expect(judge(scan()).ok).toBe(true);
    const verdict = judge(scan(found(finding('A', 'medium'))));
    expect(verdict.ok).toBe(true);
    expect(verdict.advice).toHaveLength(1);
  });

  it.each(['critical', 'high'])('fails a %s finding nobody has answered', (severity) => {
    const verdict = judge(scan(found(finding('NO-DELETION', severity))));
    expect(verdict.ok).toBe(false);
    expect(verdict.unanswered).toHaveLength(1);
  });

  it('passes a finding its waiver answers, at that severity alone', () => {
    const waived = { ...found(finding('NO-DELETION', 'critical')), waivers: [claim] };
    expect(judge(scan(waived)).ok).toBe(true);
    const lower = { ...found(finding('NO-DELETION', 'high')), waivers: [claim] };
    expect(judge(scan(lower)).unanswered).toHaveLength(1);
  });

  it('never lets accepted words answer a finding: they were taken out before the scan', () => {
    const second = { ...found(finding(words.finding_id, 'high')), waivers: [words] };
    expect(judge(scan(second)).unanswered).toHaveLength(1);
  });

  it('fails a claim the scanner does not make any more', () => {
    expect(judge(scan({ waivers: [claim] })).problems).toEqual([
      'NO-DELETION: not reported any more, take the waiver out',
    ]);
  });

  it.each([
    ['a scan that did not run', { coverage: null, note: 'timeout', findings: [] }, 'timeout'],
    [
      'a phone it did not see',
      { coverage: { ...coverage, android: false }, note: '', findings: [] },
      'no android project',
    ],
    [
      'an incomplete scan',
      { coverage: { ...coverage, state: 'incomplete', reason: 'scan error' }, findings: [] },
      'scan error',
    ],
  ])('fails %s', (_, scanned, problem) => {
    const verdict = judge(scan({ scanned, waivers: [claim] }));
    expect(verdict.ok).toBe(false);
    expect(verdict.problems.join('\n')).toContain(problem);
  });

  it('lists a waiver due another look, and does not fail for it', () => {
    const old = { ...words, checked_on: '2026-01-01' };
    const verdict = judge(scan({ waivers: [old] }));
    expect(verdict).toMatchObject({ ok: true, accepted: [old], due: [old] });
    const text = verdictLines({ app: 'App', scanner: '2.5.7', verdict, notScanned: [] });
    expect(text.join('\n')).toContain(
      '`BOTH-PLACEHOLDER (src/auth/strings.ts)`, last on 2026-01-01',
    );
  });

  it('fails when the scanner says it skipped a part', () => {
    const report = 'Note. Template strings in JS and TS files were not checked for localhost.';
    expect(judge(scan({ report })).problems).toEqual([report]);
  });

  it('fails when the scanner’s report is missing: a part it skipped would go unseen', () => {
    const verdict = judge(scan({ report: '' }));
    expect(verdict.ok).toBe(false);
    expect(verdict.problems).toEqual([expect.stringContaining('report is missing')]);
  });

  it('says what to answer, what was accepted and why, and what was not scanned', () => {
    const verdict = judge(
      scan({
        ...found(finding('NEW', 'high'), finding('NO-DELETION', 'critical')),
        waivers: [claim],
      }),
    );
    const text = verdictLines({ app: 'App', scanner: '2.5.7', verdict, notScanned: ['docs'] });
    expect(text[0]).toBe('## Store scan: App, FAIL');
    expect(text.join('\n')).toContain('- **high** `NEW` NEW');
    expect(text.join('\n')).toContain('- `NO-DELETION`: It is in Settings.');
    expect(text.at(-1)).toBe('docs');
  });
});

describe('the wrapper that keeps the scanner’s report', () => {
  const wrapped = (report: string) =>
    spawnSync('bash', [path.join(REPO, 'scripts/store-scan/guard.sh'), 'an argument'], {
      encoding: 'utf8',
      env: {
        ...process.env,
        STORE_SCAN_GUARD: path.join(root, 'guard'),
        STORE_SCAN_REPORT: report,
      },
    });

  it('keeps the whole report, and passes on the scanner’s words and its verdict', () => {
    write('guard', 'echo "Note. $1 was not checked."\nexit 3\n');
    const ran = wrapped(path.join(root, 'report.txt'));
    expect([ran.status, ran.stdout]).toEqual([3, 'Note. an argument was not checked.\n']);
    expect(read('report.txt')).toBe(ran.stdout);
  });

  it('leaves no report when it could not be written, and still passes on the verdict', () => {
    write('guard', 'echo "Note. $1 was not checked."\n');
    const report = path.join(root, 'no-such-folder', 'report.txt');
    expect(wrapped(report).status).toBe(0);
    expect(existsSync(report)).toBe(false);
  });
});

describe('this app', () => {
  const inRepo = (name: string) =>
    JSON.parse(readFileSync(path.join(REPO, 'scripts/store-scan', name), 'utf8'));
  const { waivers } = inRepo('waivers.json') as { waivers: (typeof words & typeof claim)[] };

  it('names files that are there (the native ones are made by prebuild)', () => {
    const { ships } = inRepo('settings.json') as { ships: string[] };
    const made = ['ios', 'android'];
    const absent = ships.filter((entry) => !existsSync(path.join(REPO, entry)));
    expect(absent.filter((entry) => !made.includes(entry))).toEqual([]);
  });

  it('accepts only words and proofs that are in the repository', () => {
    const problems = waivers.flatMap((waiver) => [
      ...proofProblems(REPO, waiver),
      ...(waiver.text === undefined
        ? []
        : proofProblems(REPO, { proof: [{ file: waiver.file, text: waiver.text }] })),
    ]);
    expect(problems).toEqual([]);
  });
});
