// The schema, brought up to date before the server takes a request: on every boot (main.ts), or
// once by `npm run migrate` (migrate-cli.ts). A migration that fails stops the boot: a server
// running against a schema it does not match is the worse failure. node-pg-migrate takes an
// advisory lock; 'wait' makes a second replica booting at the same time wait for the first rather
// than fail. Applied migrations are kept in `pgmigrations`, so a run with nothing new applies
// nothing.

import { fileURLToPath } from 'node:url';

import { runner } from 'node-pg-migrate';

/** server/migrations, from src/ (the tests) and from dist/ (the built server) alike. */
export const MIGRATIONS_DIR = fileURLToPath(new URL('../migrations', import.meta.url));
export const MIGRATIONS_TABLE = 'pgmigrations';

const SQL_STATE = /^[0-9A-Z]{5}$/;

// node-pg-migrate's own lines name files and quote SQL; none of them goes to the log. What failed
// is reported by the error's SQLSTATE (sqlStateOf).
const SILENT = { debug: () => undefined, info: () => undefined, warn: () => undefined, error: () => undefined };

/** How many migrations were applied. */
export async function migrate(databaseUrl: string): Promise<number> {
  const applied = await runner({
    databaseUrl,
    dir: MIGRATIONS_DIR,
    direction: 'up',
    migrationsTable: MIGRATIONS_TABLE,
    count: Infinity,
    singleTransaction: true,
    checkOrder: true,
    advisoryLockMode: 'wait',
    logger: SILENT,
    verbose: false,
  });
  return applied.length;
}

/** A Postgres error's SQLSTATE (42P07 and the like): a code, never the message. */
export function sqlStateOf(error: unknown): string | undefined {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' && SQL_STATE.test(code) ? code : undefined;
}
