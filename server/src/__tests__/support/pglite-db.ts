// The database for the tests: PGlite, a real Postgres in this process (WASM), with no socket and
// no server. The schema is the migration files' own text, the part under "-- Up Migration", so the
// tests run on exactly the SQL a deploy applies.

import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { PGlite } from '@electric-sql/pglite';

import { MIGRATIONS_DIR } from '../../migrate.js';
import type { Db, Row } from '../../people/db.js';

const UP = /^\s*--[\s-]*up\s+migration/im;
const DOWN = /^\s*--[\s-]*down\s+migration/im;

/** The part of a migration file node-pg-migrate applies going up. */
export function upSqlOf(content: string): string {
  const up = content.search(UP);
  const down = content.search(DOWN);
  if (up < 0) return content;
  return content.slice(up, down < up ? undefined : down);
}

export function migrationFiles(): string[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((name) => name.endsWith('.sql'))
    .sort();
}

export type TestDb = Db & Readonly<{ pglite: PGlite; reset: () => Promise<void> }>;

const EVERY_TABLE = 'TRUNCATE people CASCADE';

export async function testDb(): Promise<TestDb> {
  const pglite = new PGlite();
  for (const name of migrationFiles()) {
    await pglite.exec(upSqlOf(readFileSync(path.join(MIGRATIONS_DIR, name), 'utf8')));
  }
  return {
    pglite,
    query: async (text, params = []) => {
      const result = await pglite.query<Row>(text, [...params]);
      return { rows: result.rows };
    },
    reset: async () => {
      await pglite.exec(EVERY_TABLE);
    },
    close: () => pglite.close(),
  };
}
