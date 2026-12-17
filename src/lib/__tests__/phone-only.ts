// What the phone-only values' tests share (the kilos lifted and the drinks, PRD-002; the pattern of
// src/weight/__tests__/weight-privacy.test.ts): every query key a family can make, the persisted
// cache's text after answers that carry fields the schemas do not name, each logger call's
// arguments, and whether a folder's code reaches the API, the query cache or the network.

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { persistQueryClientSave } from '@tanstack/react-query-persist-client';

import {
  createQueryClient,
  createQueryPersister,
  persistOptions,
  QUERY_CACHE_STORAGE_KEY,
} from '../../api/query-client';
import { KEY_FAMILIES, queryKeys } from '../../api/query-keys';
import { BookSchema } from '../../book/schemas';
import { BoardsSchema } from '../../boards/schemas';
import { boardsBody } from '../../boards/__tests__/fixtures';
import type { KeyValueStorage } from '../../storage/encrypted-storage';
import { programmeItem } from '../../programmes/__tests__/fixtures';
import { ProgrammesSchema } from '../../programmes/schemas';
import { TodaySchema } from '../../today/schemas';
import { todayBody } from '../../today/__tests__/fixtures';

export const SRC = join(__dirname, '..', '..');

export function sourceFiles(dir: string): readonly string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sourceFiles(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

/** Every segment of a sample key of each family, and each family's pattern. */
export function keySegments(): readonly string[] {
  const samples = [
    queryKeys.me(),
    queryKeys.group(),
    queryKeys.invite('K7M2QX'),
    queryKeys.today(),
    queryKeys.boards(),
    queryKeys.book(),
    queryKeys.programmes(),
    queryKeys.days('2027-01-01', '2027-01-31'),
  ];
  const patterns = Object.values(KEY_FAMILIES).flatMap((family) => family.pattern);
  return [...samples.flat(), ...patterns].map(String);
}

/**
 * The persisted cache's text after Today, the boards, the book and the programmes answer with
 * `slipped` added (to a programme itself too).
 */
export async function cacheTextWith(
  storage: KeyValueStorage,
  slipped: Readonly<Record<string, unknown>>,
): Promise<string> {
  const queryClient = createQueryClient();
  queryClient.setQueryData(queryKeys.today(), TodaySchema.parse({ ...todayBody(), ...slipped }));
  queryClient.setQueryData(queryKeys.boards(), BoardsSchema.parse({ ...boardsBody(), ...slipped }));
  queryClient.setQueryData(queryKeys.book(), BookSchema.parse({ mine: [], group: [], ...slipped }));
  queryClient.setQueryData(
    queryKeys.programmes(),
    ProgrammesSchema.parse({ programmes: [programmeItem(slipped)], ...slipped }),
  );
  const persister = createQueryPersister(storage);
  await persistQueryClientSave({ queryClient, ...persistOptions(persister, 'person-1') });
  return storage.getItem(QUERY_CACHE_STORAGE_KEY) ?? '';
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
export const withoutWords = (call: string) =>
  call
    .replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`/g, "''")
    .replace(/^logger\.\w+/, '');

/** Every logger call in the app whose arguments match `words`, with its file. */
export function loggedWith(words: RegExp): readonly string[] {
  return sourceFiles(SRC).flatMap((file) =>
    loggerCalls(readFileSync(file, 'utf8'))
      .map(withoutWords)
      .filter((call) => words.test(call))
      .map((call) => `${relative(SRC, file)}: ${call}`),
  );
}

/** The files of a folder that reach the API, the query cache or the network. */
export function reachingFiles(folder: string): readonly string[] {
  const reaching = /from '(@tanstack\/[^']+|[^']*\/api\/[^']+|[^']*app-state\/[^']+)'|\bfetch\(/;
  const files = sourceFiles(join(SRC, folder));
  if (files.length === 0) throw new Error(`no source in ${folder}`);
  return files
    .filter((file) => reaching.test(readFileSync(file, 'utf8')))
    .map((file) => relative(SRC, file));
}
