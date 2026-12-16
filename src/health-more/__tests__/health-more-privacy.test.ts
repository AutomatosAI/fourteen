// More from Health is read on the phone and shown only to the person (US-210), as weight is
// (src/weight/__tests__/weight-privacy.test.ts): nothing under src/health-more reaches the API, the
// query cache, the session's client or the network, so nothing here sends any of it (the one way a
// figure leaves is the week's averages, sent by src/coach-week only once the person lets coaches
// see their week, PRD-003 US-305: src/coach-week/__tests__); no query key names a kind; no log line carries a figure; and leaving the session (sign-out,
// an ended session, delete all) clears what the phone remembers of it with the rest of the store.

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { describe, expect, it } from 'vitest';

import { createQueryClient, createQueryPersister } from '../../api/query-client';
import { KEY_FAMILIES } from '../../api/query-keys';
import { writeKept } from '../../lib/kept';
import { clearUserData, PHONE_CHOICES } from '../../session/leave';
import { memoryStorage } from '../../storage/encrypted-storage';
import { HEALTH_MORE_STORAGE_KEY, MORE_KINDS, withAsked, MORE_FIRST } from '../memory';

const SRC = join(__dirname, '..', '..');
const FOLDER = join(SRC, 'health-more');
const KIND_WORDS = /steps?|distance|sleep|heart|resting/i;

function sourceFiles(dir: string): readonly string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sourceFiles(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

/** Each logger call's text, from `logger.x(` to its closing bracket, string literals removed. */
function loggerArguments(text: string): readonly string[] {
  const calls: string[] = [];
  const opening = /\blogger\.(debug|info|warn|error)\(/g;
  for (let found = opening.exec(text); found !== null; found = opening.exec(text)) {
    let depth = 1;
    let end = found.index + found[0].length;
    while (depth > 0 && end < text.length) {
      if (text[end] === '(') depth += 1;
      if (text[end] === ')') depth -= 1;
      end += 1;
    }
    calls.push(text.slice(found.index + found[0].length, end - 1));
  }
  return calls.map((call) => call.replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"/g, "''"));
}

describe('more from Health stays with the person', () => {
  it('nothing under src/health-more reaches the API, the query cache or the network', () => {
    const reaching = /from '(@tanstack\/[^']+|[^']*\/api\/[^']+|[^']*app-state\/[^']+)'|\bfetch\(/;
    const files = sourceFiles(FOLDER);
    expect(files.length).toBeGreaterThan(5);
    const offenders = files
      .filter((file) => reaching.test(readFileSync(file, 'utf8')))
      .map((file) => relative(SRC, file));
    expect(offenders).toEqual([]);
  });

  it('no query key family names a kind', () => {
    const patterns = Object.values(KEY_FAMILIES).flatMap((family) => family.pattern);
    expect(patterns.filter((segment) => KIND_WORDS.test(String(segment)))).toEqual([]);
  });

  it('every log line under src/health-more passes the words and a failure’s class only', () => {
    const args = sourceFiles(FOLDER).flatMap((file) => loggerArguments(readFileSync(file, 'utf8')));
    expect(args.length).toBeGreaterThan(0);
    expect(args.filter((call) => call.trim() !== "'', classOf(error)")).toEqual([]);
  });

  it('the store keeps which kinds were asked for, never a figure', () => {
    const asked = MORE_KINDS.reduce(withAsked, MORE_FIRST);
    expect(JSON.stringify(asked)).not.toMatch(/\d/);
  });
});

describe('leaving clears it', () => {
  it('sign-out, an ended session and delete all (one clearing) remove the entry', async () => {
    const storage = memoryStorage();
    writeKept(storage, HEALTH_MORE_STORAGE_KEY, withAsked(MORE_FIRST, 'sleep'));
    expect(PHONE_CHOICES).not.toContain(HEALTH_MORE_STORAGE_KEY);
    await clearUserData({
      queryClient: createQueryClient(),
      persister: createQueryPersister(storage),
      provider: { signOut: async () => undefined },
      keys: { keys: async () => [], remove: async () => undefined },
      storage: () => storage,
      storagePersistent: () => true,
    });
    expect(storage.getItem(HEALTH_MORE_STORAGE_KEY)).toBeNull();
  });
});
