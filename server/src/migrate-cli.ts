// `npm run migrate` (after `npm run build`): applies any new migration once and exits. Reads
// DATABASE_URL only. The server also migrates on every boot, so this is for a release step or a
// check by hand; it never prints the address or a migration's SQL.

import { createLogger, errorKindOf } from './logger.js';
import { migrate, sqlStateOf } from './migrate.js';
import { loadDatabaseUrl } from './settings.js';

const log = createLogger();

async function run(env: NodeJS.ProcessEnv): Promise<void> {
  const loaded = loadDatabaseUrl(env);
  if (!loaded.ok) {
    for (const problem of loaded.problems) process.stderr.write(`fourteen-server migrate: ${problem}\n`);
    process.exitCode = 1;
    return;
  }
  try {
    log.info('migrate.done', { count: await migrate(loaded.value) });
  } catch (error) {
    log.error('migrate.failed', { kind: errorKindOf(error), sqlState: sqlStateOf(error) });
    process.exitCode = 1;
  }
}

void run(process.env);
