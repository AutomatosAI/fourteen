// The key scan: no value shaped like an Automatos key, a Clerk secret key or a Clerk webhook
// signing secret anywhere in the repository. The app holds none of them: its one Clerk value is
// the publishable key, read from EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY at build time, and the server's
// secrets live in its host's variables. Runs in CI on every pull request and every push to main
// (.github/workflows/key-scan.yml), with no install: plain Node.
//
// The shapes, each a prefix then 16 or more letters or digits:
// - an Automatos key: ak_srv_, ak_pub_ or ak_prod_ (the prefixes Automatos mints keys with);
// - a Clerk secret key: sk_live_ or sk_test_;
// - a Clerk webhook signing secret: whsec_ and its base64.
// The prefixes match in any case (AK_SRV_ as well as ak_srv_), and never straight after a letter or
// a digit (TASK_TEST_… is a name, not a key). So a bare prefix in code or prose is not one. A test builds a fake key by joining its parts.
//
// Every file git tracks is read as bytes, up to 20 MiB a file (a larger one is not read: none is
// tracked today). The bytes are read as latin1, so no encoding is refused, and that text is searched
// twice: as it is, and with every NUL byte taken out, which reads UTF-16 text (LE or BE) holding
// ASCII. A finding names the file, the line and the kind of key, never the value.
//
// With --base <ref> (a pull request), every line the branch's commits add since <ref> is read too
// (`git log -p <ref>..HEAD`): that covers the net diff, and a key added in one commit and taken out
// in a later one, which is still in the branch's history. A `+++ ` line is a file's name only in a
// file's header (after `diff --git`, before its first `@@`); inside a hunk every `+` line is an
// added line, whatever follows the `+`.
//
// What it does not catch: a key split across lines or across strings ('ak_srv_' + rest), a key
// encoded (base64, hex, URL-encoded, compressed, in an image or an archive), a key in a file over
// the size cap, and a key in a commit that is already on the base branch. It is a net for the
// common slip, not proof that the repository holds no secret.

import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Each shape's first group is its prefix, the only part a finding repeats.
export const KEY_SHAPES = Object.freeze([
  { kind: 'automatos', shape: /(?<![0-9A-Za-z])(ak_(?:srv|pub|prod))_[0-9A-Za-z]{16,}/i },
  { kind: 'clerk', shape: /(?<![0-9A-Za-z])(sk_(?:live|test))_[0-9A-Za-z]{16,}/i },
  { kind: 'webhook', shape: /(?<![0-9A-Za-z])(whsec)_[0-9A-Za-z+/]{16,}/i },
]);
const MAX_BYTES = 20 * 1024 * 1024;
const LIST_BUFFER = 64 * 1024 * 1024;
const LOG_BUFFER = 256 * 1024 * 1024;

/** What one line holds that is shaped like a key: [{ kind, prefix }], prefix like ak_srv. */
function keysIn(line) {
  return KEY_SHAPES.flatMap(({ kind, shape }) => {
    const match = shape.exec(line);
    return match ? [{ kind, prefix: match[1] }] : [];
  });
}

/** The lines of `text` that hold something shaped like a key: [{ line, kind, prefix }]. */
export function findKeys(text) {
  return text
    .split('\n')
    .flatMap((line, index) => keysIn(line).map((found) => ({ line: index + 1, ...found })));
}

/**
 * A file's bytes searched as latin1 text, then with every NUL taken out (UTF-16 holding ASCII):
 * each finding once.
 */
export function findKeysInBytes(bytes) {
  const text = Buffer.from(bytes).toString('latin1');
  const seen = new Set();
  return [...findKeys(text), ...findKeys(text.replaceAll('\0', ''))].filter((found) => {
    const key = `${found.line}:${found.kind}:${found.prefix.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** One tracked file's findings; a file deleted in the working tree or over the cap has none. */
function scanFile(root, file) {
  const full = path.join(root, file);
  let size = 0;
  try {
    size = statSync(full).size;
  } catch {
    return []; // listed but not on disk (deleted in the working tree): nothing to read
  }
  if (size > MAX_BYTES) return [];
  return findKeysInBytes(readFileSync(full)).map((found) => ({ file, ...found }));
}

/** Every finding in the files git tracks under `root`: [{ file, line, kind, prefix }]. */
export function scanRepo(root) {
  const listed = execFileSync('git', ['ls-files', '-z'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: LIST_BUFFER,
  });
  return listed
    .split('\0')
    .filter((file) => file !== '')
    .flatMap((file) => scanFile(root, file));
}

const COMMIT_MARK = '@@commit:';
const FILE_START = 'diff --git ';
const HUNK_START = '@@ ';

/** One line of the log read against where it falls: a commit, a file's header or a hunk. */
function readLogLine(state, line) {
  if (line.startsWith(COMMIT_MARK)) {
    return { ...state, commit: line.slice(COMMIT_MARK.length), inHeader: false };
  }
  if (line.startsWith(FILE_START)) return { ...state, inHeader: true };
  if (state.inHeader) {
    if (line.startsWith(HUNK_START)) return { ...state, inHeader: false };
    if (line.startsWith('+++ ')) return { ...state, file: line.replace(/^\+\+\+ (b\/)?/, '') };
    return state;
  }
  if (!line.startsWith('+')) return state;
  const found = keysIn(line.slice(1)).map((key) => ({
    commit: state.commit,
    file: state.file,
    ...key,
  }));
  return { ...state, findings: [...state.findings, ...found] };
}

/** Every finding in the lines of a `git log -p` text: [{ commit, file, kind, prefix }]. */
export function findAdded(log) {
  return log
    .split('\n')
    .reduce(readLogLine, { commit: '', file: '', inHeader: false, findings: [] }).findings;
}

/** Every finding in the lines the commits since `base` add. */
export function scanAdded(root, base) {
  const log = execFileSync(
    'git',
    [
      'log',
      '-p',
      '--no-color',
      '--no-ext-diff',
      `--pretty=format:${COMMIT_MARK}%h`,
      `${base}..HEAD`,
    ],
    { cwd: root, encoding: 'utf8', maxBuffer: LOG_BUFFER },
  );
  return findAdded(log);
}

const WHAT = Object.freeze({
  automatos: 'an Automatos key',
  clerk: 'a Clerk secret key',
  webhook: 'a Clerk webhook signing secret',
});
const EXPOSED = Object.freeze({
  automatos: 'Take it out, and treat that key as exposed: revoke it and mint a new one.',
  clerk:
    "Take it out, and treat that key as exposed: roll it in the Clerk application's dashboard.",
  webhook:
    "Take it out, and treat that secret as exposed: roll it on the Clerk application's webhook endpoint.",
});

/** One finding as a line for the log: where, and what kind of key, never the value. */
export function describe({ file, line = 0, commit = '', kind, prefix }) {
  const where = commit ? `${commit} ${file}: adds a line that` : `${file}:${line}:`;
  return `${where} looks like ${WHAT[kind]} (${prefix}_...). ${EXPOSED[kind]}`;
}

function main() {
  const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
  const baseAt = process.argv.indexOf('--base');
  const base = baseAt > 0 ? process.argv[baseAt + 1] : undefined;
  const findings = [...scanRepo(root), ...(base ? scanAdded(root, base) : [])];
  findings.forEach((finding) => process.stderr.write(`${describe(finding)}\n`));
  if (findings.length > 0) {
    process.exitCode = 1;
    return;
  }
  process.stdout.write(
    'key scan: no Automatos key, Clerk secret key or webhook signing secret in the repository\n',
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
