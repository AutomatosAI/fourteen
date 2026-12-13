// The server's start: settings checked (a missing or wrong one stops it, named, never its value),
// migrations applied (a failure stops it), then the app on PORT. SIGTERM (a stop or a redeploy)
// closes the listener, lets open requests finish for a few seconds, then exits.

import pg from 'pg';

import { createApp } from './app.js';
import { createAutomatos } from './automatos/index.js';
import { ROUND_UP_EVERY_MS, runRoundUps } from './chat/round-up.js';
import { createChatStores } from './chat/stores.js';
import { createClerk } from './clerk/index.js';
import { createConsentStore } from './consent/store.js';
import { createDayStore } from './days/store.js';
import type { AppDeps } from './deps.js';
import { createGroupStore } from './groups/store.js';
import { createInviteStore } from './invites/store.js';
import { createLogger, errorKindOf } from './logger.js';
import { migrate, sqlStateOf } from './migrate.js';
import { pgDb } from './people/db.js';
import { createStore } from './people/store.js';
import { loadSettings, type Settings } from './settings.js';

const POOL_MAX = 10;
/** /readyz answers 503 rather than hang when the database does not take a connection. */
const CONNECT_TIMEOUT_MS = 5000;
const STOP_GRACE_MS = 10_000;
const log = createLogger();

function refuseToStart(problems: readonly string[]): void {
  for (const problem of problems) process.stderr.write(`fourteen-server will not start: ${problem}\n`);
  process.exitCode = 1;
}

/** Railway sets these on every deploy; behind its edge, X-Real-IP is the client's address. */
function behindRailway(env: NodeJS.ProcessEnv): boolean {
  return Boolean(env.RAILWAY_ENVIRONMENT_ID ?? env.RAILWAY_PROJECT_ID);
}

/** The Sunday round-up and the crown lines, every minute (chat/round-up.ts). */
function startRoundUps(deps: AppDeps): NodeJS.Timeout {
  const timer = setInterval(() => {
    runRoundUps(deps, new Date()).catch((error: unknown) => log.error('job.failed', { kind: errorKindOf(error) }));
  }, ROUND_UP_EVERY_MS);
  timer.unref();
  return timer;
}

function listen(settings: Settings, env: NodeJS.ProcessEnv): void {
  const pool = new pg.Pool({
    connectionString: settings.databaseUrl,
    max: POOL_MAX,
    connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
  });
  pool.on('error', (error) => log.error('database.fault', { kind: errorKindOf(error), sqlState: sqlStateOf(error) }));
  const db = pgDb(pool);
  // Nothing calls Automatos at start: the first call is a person's POST /v1/consent, or the round-up.
  const deps: AppDeps = {
    store: createStore(db),
    consents: createConsentStore(db),
    groups: createGroupStore(db),
    invites: createInviteStore(db),
    days: createDayStore(db),
    clerk: createClerk({ secretKey: settings.clerkSecretKey, authorizedParties: settings.clerkAuthorizedParties }),
    automatos: createAutomatos({
      apiUrl: settings.automatos.apiUrl,
      serverKey: settings.automatos.serverKey,
      retentionDays: settings.automatos.retentionDays,
    }),
    chat: createChatStores(db),
    coaches: settings.automatos.agents,
    inviteLinkBase: settings.inviteLinkBase,
    log,
    trustRealIp: behindRailway(env),
    now: () => new Date(),
    tuning: { turnsPerDay: settings.chatTurnsPerDay },
  };
  const server = createApp(deps).listen(settings.port, () => log.info('server.started', { count: settings.port }));
  server.on('error', (error) => {
    log.error('server.fault', { kind: errorKindOf(error) });
    process.exit(1);
  });
  const roundUps = startRoundUps(deps);
  const stop = (): void => {
    log.info('server.stopping');
    clearInterval(roundUps);
    setTimeout(() => process.exit(0), STOP_GRACE_MS).unref();
    server.close(() => {
      void db.close().finally(() => process.exit(0));
    });
  };
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
}

async function start(env: NodeJS.ProcessEnv): Promise<void> {
  const loaded = loadSettings(env);
  if (!loaded.ok) return refuseToStart(loaded.problems);
  try {
    log.info('migrate.done', { count: await migrate(loaded.value.databaseUrl) });
  } catch (error) {
    log.error('migrate.failed', { kind: errorKindOf(error), sqlState: sqlStateOf(error) });
    return refuseToStart(['the database migrations did not apply (the migrate.failed line has its SQLSTATE)']);
  }
  listen(loaded.value, env);
}

// Node would print an uncaught error's message and stack, which may hold what a request carried.
process.on('uncaughtException', (error) => {
  log.error('server.fault', { kind: errorKindOf(error) });
  process.exit(1);
});
process.on('unhandledRejection', (reason) => log.error('server.fault', { kind: errorKindOf(reason) }));

void start(process.env);
