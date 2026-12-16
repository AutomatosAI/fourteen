// `npm run erase` (after `npm run build`; in the deployed image, from the service's shell): answers
// a delete request sent by email without SQL (docs/release/delete-requests.md). Reads DATABASE_URL
// only, on one connection of its own, and never prints the address. What it does is
// people/erase-command.ts: `status <clerk user id>`, and `start <clerk user id> --yes`, which sets
// the mark the app's "Delete all my data" sets and leaves the work to the server's own job.

import pg from 'pg';

import { createLogger, errorKindOf } from './logger.js';
import { sqlStateOf } from './migrate.js';
import { pgDb } from './people/db.js';
import { runEraseCommand } from './people/erase-command.js';
import { createEraseStore } from './people/erase-store.js';
import { loadDatabaseUrl } from './settings.js';

const CONNECT_TIMEOUT_MS = 5000;
const log = createLogger((line) => process.stderr.write(`${line}\n`));

async function run(env: NodeJS.ProcessEnv, argv: readonly string[]): Promise<number> {
  const loaded = loadDatabaseUrl(env);
  if (!loaded.ok) {
    for (const problem of loaded.problems) process.stderr.write(`fourteen-server erase: ${problem}\n`);
    return 1;
  }
  const db = pgDb(new pg.Pool({ connectionString: loaded.value, max: 1, connectionTimeoutMillis: CONNECT_TIMEOUT_MS }));
  try {
    return await runEraseCommand(argv, {
      erasing: createEraseStore(db),
      now: () => new Date(),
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
