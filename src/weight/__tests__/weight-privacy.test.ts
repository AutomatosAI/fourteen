// Weight never leaves the phone and never reaches anything that could carry it off (US-109): no
// query key names it, the persisted query cache never holds it (the weight is its own encrypted
// entry, and the server's answers are parsed with schemas that drop a field they do not name), no
// log line carries it, and nothing under src/weight reaches the API, the query cache or the
// network. The request bodies themselves are held by src/api/__tests__/request-bodies.test.ts.

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { persistQueryClientSave } from '@tanstack/react-query-persist-client';
import { describe, expect, it } from 'vitest';

import {
  createQueryClient,
  createQueryPersister,
  persistOptions,
  QUERY_CACHE_STORAGE_KEY,
} from '../../api/query-client';
import { KEY_FAMILIES, queryKeys } from '../../api/query-keys';
import { BoardsSchema } from '../../boards/schemas';
import { boardsBody } from '../../boards/__tests__/fixtures';
import { writeKept } from '../../lib/kept';
import { memoryStorage } from '../../storage/encrypted-storage';
import { TodaySchema } from '../../today/schemas';
import { todayBody } from '../../today/__tests__/fixtures';
import { WEIGHT_STORAGE_KEY, withTyped, withMode, WEIGHT_OFF } from '../weight';

const SRC = join(__dirname, '..', '..');
const WEIGHT_WORDS = /weight|kilo|\bkgs?\b|percent/i;
/** Distinctive values: found anywhere in the cache text, they could only have come from weight. */
const START_KG = 87.3;
const LATEST_KG = 85.7;

function sourceFiles(dir: string): readonly string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sourceFiles(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

/** Each logger call's text, from `logger.x(` to its closing bracket. */
function loggerCalls(text: string): readonly string[] {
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
    calls.push(text.slice(found.index, end));
  }
  return calls;
}

/** What a call passes besides its words: string literals and the logger's own name removed. */
const withoutWords = (call: string) =>
  call
    .replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`/g, "''")
    .replace(/^logger\.\w+/, '');

function keptWeight() {
  const storage = memoryStorage();
  const on = withMode(WEIGHT_OFF, 'only_me');
  const typed = withTyped(withTyped(on, 'start', START_KG, 1), 'latest', LATEST_KG, 2);
  writeKept(storage, WEIGHT_STORAGE_KEY, typed);
  return storage;
}

describe('weight stays on the phone', () => {
  it('no query key, of any family, names a weight', () => {
    const samples = [
      queryKeys.me(),
      queryKeys.group(),
      queryKeys.invite('K7M2QX'),
      queryKeys.today(),
      queryKeys.boards(),
      queryKeys.days('2027-01-01', '2027-01-31'),
    ];
    expect(samples.flat().filter((segment) => WEIGHT_WORDS.test(String(segment)))).toEqual([]);
    const patterns = Object.values(KEY_FAMILIES).flatMap((family) => family.pattern);
    expect(patterns.filter((segment) => WEIGHT_WORDS.test(String(segment)))).toEqual([]);
  });

  it('the persisted cache never holds it, even when an answer carries a field it does not name', async () => {
    const storage = keptWeight();
    expect(WEIGHT_STORAGE_KEY).not.toBe(QUERY_CACHE_STORAGE_KEY);
    const queryClient = createQueryClient();
    const slipped = { weightKg: START_KG, percentChange: -1.8 };
    queryClient.setQueryData(queryKeys.today(), TodaySchema.parse({ ...todayBody(), ...slipped }));
    queryClient.setQueryData(
      queryKeys.boards(),
      BoardsSchema.parse({ ...boardsBody(), ...slipped }),
    );
    const persister = createQueryPersister(storage);
    await persistQueryClientSave({ queryClient, ...persistOptions(persister, 'person-1') });
    const cache = storage.getItem(QUERY_CACHE_STORAGE_KEY) ?? '';
    expect(cache.length).toBeGreaterThan(0);
    expect(cache).not.toMatch(WEIGHT_WORDS);
    expect(cache).not.toContain(String(START_KG));
    expect(cache).not.toContain(String(LATEST_KG));
  });

  it('no log line anywhere in the app passes a weight, a reading or a percent', () => {
    const offenders = sourceFiles(SRC).flatMap((file) =>
      loggerCalls(readFileSync(file, 'utf8'))
        .map(withoutWords)
        .filter((call) => /weight|kilo|\bkgs?\b|percent|reading|latest|\bstart\b/i.test(call))
        .map((call) => `${relative(SRC, file)}: ${call}`),
    );
    expect(offenders).toEqual([]);
  });

  it('finds a log call that would carry one (the scan is not blind)', () => {
    const calls = loggerCalls("logger.warn('[weight] read', state.latest.kg, f(x));").map(
      withoutWords,
    );
    expect(calls).toEqual(["('', state.latest.kg, f(x))"]);
  });

  it('nothing under src/weight reaches the API, the query cache or the network', () => {
    const reaching = /from '(@tanstack\/[^']+|[^']*\/api\/[^']+|[^']*app-state\/[^']+)'|\bfetch\(/;
    const files = sourceFiles(join(SRC, 'weight'));
    expect(files.length).toBeGreaterThan(0);
    const offenders = files
      .filter((file) => reaching.test(readFileSync(file, 'utf8')))
      .map((file) => relative(SRC, file));
    expect(offenders).toEqual([]);
  });
});
