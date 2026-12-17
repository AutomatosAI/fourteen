// `npm run usage` (after `npm run build`; in the deployed image, from the service's shell): the weekly
// totals as a table (PRD-004 US-418; README.md, "The weekly counts"). Reads DATABASE_URL only, on one
// connection of its own, and never prints the address. What it prints is usage/command.ts. It writes
// nothing: the server's own job makes the totals (usage/jobs.ts).

import pg from 'pg';

import { createLogger, errorKindOf } from './logger.js';
import { sqlStateOf } from './migrate.js';
import { pgDb } from './people/db.js';
import { loadDatabaseUrl } from './settings.js';
import { runUsageCommand } from './usage/command.js';
import { createTotalsStore } from './usage/totals-store.js';

const CONNECT_TIMEOUT_MS = 5000;
const log = createLogger((line) => process.stderr.write(`${line}\n`));

async function run(env: NodeJS.ProcessEnv, argv: readonly string[]): Promise<number> {
  const loaded = loadDatabaseUrl(env);
  if (!loaded.ok) {
    for (const problem of loaded.problems) process.stderr.write(`fourteen-server usage: ${problem}\n`);
    return 1;
  }
  const db = pgDb(new pg.Pool({ connectionString: loaded.value, max: 1, connectionTimeoutMillis: CONNECT_TIMEOUT_MS }));
  try {
    return await runUsageCommand(argv, {
      totals: createTotalsStore(db),
      out: (line) => process.stdout.write(`${line}\n`),
      err: (line) => process.stderr.write(`${line}\n`),
    });
  } catch (error) {
    log.error('database.fault', { kind: errorKindOf(error), sqlState: sqlStateOf(error) });
    return 1;
  } finally {
    await db.close();
  }
}

void run(process.env, process.argv.slice(2)).then((code) => {
  process.exitCode = code;
});
