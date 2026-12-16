// Kilos never leave the phone and never reach anything that could carry them off (US-109): no
// query key names a weight, the persisted query cache never holds kilos or the percent the person
// sent (the weight is its own encrypted entry, and the server's answers are parsed with schemas
// that drop a field they do not name; the one weight field it may hold is the boards' weight board,
// the figure that counts, which the whole group sees: US-303), no log line carries a weight or a
// percent, nothing under src/weight reaches the API, the query cache or the network, and the one
// body src/weight-share sends is `{ percent }`. The request bodies themselves are held by
// src/api/__tests__/request-bodies.test.ts.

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
/** A percent the person sent: the server answers the figure that counts, never this. */
const SENT_PERCENT = -2.7;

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
  const typed = withTyped(
    withTyped(on, 'start', START_KG, 1, '2027-01-01'),
    'latest',
    LATEST_KG,
    2,
    '2027-01-01',
  );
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
    const slipped = { weightKg: START_KG, percentChange: -1.8, percent: SENT_PERCENT };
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
    expect(cache).not.toContain(String(SENT_PERCENT));
  });

  it('with a weight board, the cache holds the figures that count and nothing more', async () => {
    const storage = keptWeight();
    const queryClient = createQueryClient();
    const board = { people: [{ memberId: 'm-1', counts: -1.6, rank: 1, percent: SENT_PERCENT }] };
    queryClient.setQueryData(
      queryKeys.boards(),
      BoardsSchema.parse({ ...boardsBody(), weight: board, weightKg: START_KG }),
    );
    const persister = createQueryPersister(storage);
    await persistQueryClientSave({ queryClient, ...persistOptions(persister, 'person-1') });
    const cache = storage.getItem(QUERY_CACHE_STORAGE_KEY) ?? '';
    expect(cache.match(new RegExp(WEIGHT_WORDS.source, 'gi'))).toEqual(['weight']);
    expect(cache).toContain('"counts":-1.6');
    expect(cache).not.toContain(String(SENT_PERCENT));
    expect(cache).not.toContain(String(START_KG));
  });

  it('src/weight-share sends one body, the percent (and start on a tap), and reads no kilos', () => {
    const files = sourceFiles(join(SRC, 'weight-share'));
    expect(files.length).toBeGreaterThan(0);
    const bodies = files.flatMap((file) => readFileSync(file, 'utf8').match(/body: .+/g) ?? []);
    expect(bodies).toHaveLength(1);
    // the objects it can send: `{ percent, start: true }` on the person's tap, else `{ percent }`
    const sent = (bodies[0] ?? '').match(/\{[^}]*\}/g) ?? [];
    expect(sent).toEqual(['{ percent, start: true }', '{ percent }']);
    // kilos are read only through `.kg`: nothing there reads one (the percent comes from percent.ts)
    const kilos = files.filter((file) => /\.kg\b/.test(readFileSync(file, 'utf8')));
    expect(kilos.map((file) => relative(SRC, file))).toEqual([]);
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
