// The store's age signal is never sent, not to Fourteen's server either, and never logged
// (PRD-003 US-309). Three holds: (1) nothing in src/age can reach a request or a log: it imports
// neither src/api, the logger, the sign-in nor fetch, and the only files that import it are the
// screens and the layout that act on it, by navigating; (2) the request bodies: sign-up, the next
// step after the signal is read, sends Clerk exactly the address, the legal flag and the code; and
// (3) every body the app sends to its server names no age (the words in AGE_WORDS), walked through
// the request-body audit's own fake server for the routes that start a person's account.

import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { CODE, EMAIL, fakePorts, run, SEND } from '../../auth/__tests__/fake-sign-up';
import { agree } from '../../consent/consent';
import { saveName } from '../../onboarding/name';
import { fakeServer } from '../../onboarding/__tests__/fake-server';

const SRC = path.resolve(__dirname, '..', '..');
const ROOT = path.resolve(SRC, '..');
const AGE_DIR = path.join(SRC, 'age');

/** The files that may import src/age: the two screens and the layout, which only navigate. */
const IMPORTERS = [
  'app/(auth)/_layout.tsx',
  'app/(auth)/adults-only.tsx',
  'src/welcome/WhoItsForScreen.tsx',
].sort();

/** Words no request body may hold in a key, about the person's age ("ageRange", "under_18"). */
const AGE_WORDS = new Set(['age', 'ages', 'birth', 'birthday', 'dob', 'adult', 'minor', '18']);

const wordsOf = (key: string): readonly string[] =>
  key
    .replace(/([a-z])([A-Z0-9])/g, '$1 $2')
    .split(/[\s_\-.]+/)
    .map((word) => word.toLowerCase());

function filesUnder(dir: string): readonly string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return entry.name === 'node_modules' || entry.name === '__tests__' ? [] : filesUnder(full);
    }
    return /\.(ts|tsx)$/.test(entry.name) ? [full] : [];
  });
}

/** The whole tree is read: more than the usual five seconds on a busy machine. */
const WHOLE_TREE_MS = 30_000;

const importsOf = (file: string): readonly string[] =>
  [...readFileSync(file, 'utf8').matchAll(/from '([^']+)'/g)].map((match) => match[1] ?? '');

function keysOf(value: unknown): readonly string[] {
  if (Array.isArray(value)) return value.flatMap(keysOf);
  if (value === null || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, inner]) => [key, ...keysOf(inner)]);
}

describe('the age signal reaches no request and no log (US-309)', () => {
  const ageFiles = filesUnder(AGE_DIR);

  it('src/age imports nothing that sends or logs', () => {
    const reaching = ageFiles.flatMap((file) =>
      importsOf(file)
        .filter((from) => /\/api\/|\/lib\/logger|\/auth\/|^@clerk\//.test(from))
        .map((from) => `${path.relative(ROOT, file)} → ${from}`),
    );
    expect(reaching).toEqual([]);
    for (const file of ageFiles) {
      const text = readFileSync(file, 'utf8');
      expect(text).not.toMatch(/\bfetch\(|console\.|logger\./);
    }
  });

  it(
    'only the screens and the layout that act on it import it',
    () => {
      const product = [...filesUnder(path.join(ROOT, 'app')), ...filesUnder(SRC)];
      const importers = product
        .filter((file) => !file.startsWith(AGE_DIR))
        .filter((file) => importsOf(file).some((from) => /(^|\/)age\//.test(from)))
        .map((file) => path.relative(ROOT, file))
        .sort();
      expect(importers).toEqual(IMPORTERS);
    },
    WHOLE_TREE_MS,
  );

  it('sign-up, right after the signal is read, sends Clerk the address, the flag and the code only', async () => {
    const ports = fakePorts();
    await run(ports, [SEND, CODE]);
    expect(ports.signUp.create.mock.calls).toEqual([
      [{ emailAddress: EMAIL, legalAccepted: true }],
    ]);
    expect(ports.signUp.verifications.verifyEmailCode.mock.calls).toEqual([[{ code: '481902' }]]);
  });

  it('the first bodies sent to the server once signed in name no age', async () => {
    const server = fakeServer({});
    await agree(server.client).catch(() => undefined);
    await saveName(server.client, 'Sam').catch(() => undefined);
    const keys = server.bodies().flatMap(keysOf);
    expect(keys.length).toBeGreaterThan(0);
    expect(keys.filter((key) => wordsOf(key).some((word) => AGE_WORDS.has(word)))).toEqual([]);
    expect(wordsOf('ageRange')).toContain('age');
    expect(wordsOf('under_18')).toContain('18');
  });
});
