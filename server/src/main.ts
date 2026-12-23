// The server's start: settings checked (a missing or wrong one stops it, named, never its value),
// migrations applied (a failure stops it), then the app on PORT, and the live chat's one LISTEN
// connection of its own (live/listener.ts). SIGTERM (a stop or a redeploy) closes every live stream
// and that connection, closes the listener, lets open requests finish for a few seconds, then exits.

import pg from 'pg';

import { createApp } from './app.js';
import { createAutomatos } from './automatos/index.js';
import { createChatStores } from './chat/stores.js';
import { createClerk } from './clerk/index.js';
import { createConsentStore } from './consent/store.js';
import { createDayStore } from './days/store.js';
import type { AppDeps } from './deps.js';
import { createGroupStore } from './groups/store.js';
import { createInviteStore } from './invites/store.js';
import { createLogger, errorKindOf } from './logger.js';
import { JOBS_EVERY_MS, runJobs } from './jobs.js';
import { createLater } from './later.js';
import { createHub, createLiveStore, createRoomsHub, handlersOf, pgClientOf, pgListener, type Live } from './live/index.js';
import { createRoomAudience } from './together/live-view.js';
import { createTogetherStore } from './together/store.js';
import { migrate, sqlStateOf } from './migrate.js';
import { LISTED_MOVES } from './moves/list.js';
import { createMoveStore } from './moves/store.js';
import { createGet } from './moves/transport.js';
import { createWger } from './moves/wger.js';
import { createCatalogue } from './catalogue/client.js';
import { createFoodStore } from './catalogue/store.js';
import { createLibraryCopy } from './library/client.js';
import { createLibraryStore } from './library/store.js';
import { pgDb } from './people/db.js';
import { createEraseStore } from './people/erase-store.js';
import { createActivityStore } from './activity/store.js';
import { createTrainingStore } from './training/store.js';
import { createMarksStore } from './usage/marks-store.js';
import { createTotalsStore } from './usage/totals-store.js';
import { createWeightStore } from './weight/store.js';
import { createGoalStore } from './goals/store.js';
import { createLeagueStore } from './leagues/store.js';
import { createStore } from './people/store.js';
import { loadRecipePictures, RECIPE_PICTURES_DIR } from './book/pictures.js';
import { createPostgresBlobs } from './photos/blobs.js';
import { createPhotoStore } from './photos/store.js';
import { createExpo } from './push/expo.js';
import { createPushStore } from './push/store.js';
import { commitOf } from './routes/health.js';
import { createBlockStore } from './safety/blocks-store.js';
import { createReportStore } from './safety/reports-store.js';
import { createWebhook } from './safety/webhook.js';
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

/** The jobs, every minute (jobs.ts): the round-up and crowns, pushes, report retention, erases. */
function startJobs(deps: AppDeps): NodeJS.Timeout {
  const timer = setInterval(() => {
    runJobs(deps, new Date()).catch((error: unknown) => log.error('job.failed', { kind: errorKindOf(error) }));
  }, JOBS_EVERY_MS);
  timer.unref();
  return timer;
}

/** What reads wger or Fourteen's copy of it: the pictures of the moves, the foods and the moves library. */
function fromWger(settings: Settings, db: ReturnType<typeof pgDb>): Pick<AppDeps, 'moves' | 'catalogue' | 'library'> {
  const copy = settings.catalogueUrl;
  return {
    moves: { list: LISTED_MOVES, store: createMoveStore(db), wger: createWger({ baseUrl: settings.wgerBaseUrl, get: createGet() }) },
    catalogue: { store: createFoodStore(db), client: copy === null ? null : createCatalogue({ baseUrl: copy, get: createGet() }) },
    library: { store: createLibraryStore(db), copy: copy === null ? null : createLibraryCopy({ baseUrl: copy, get: createGet() }) },
  };
}

function depsOf(settings: Settings, db: ReturnType<typeof pgDb>, env: NodeJS.ProcessEnv, live: Live): AppDeps {
  return {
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
    push: { store: createPushStore(db), expo: createExpo({ url: settings.push.url, accessToken: settings.push.accessToken }) },
    safety: {
      blocks: createBlockStore(db),
      reports: createReportStore(db),
      webhook: settings.reports.webhookUrl === null ? null : createWebhook(settings.reports.webhookUrl),
      reportsPerHour: settings.reports.perHour,
      reportRetentionDays: settings.reports.retentionDays,
    },
    photos: { store: createPhotoStore(db, createPostgresBlobs(db)), coachPhotos: settings.coachPhotos },
    weights: createWeightStore(db),
    activity: createActivityStore(db),
    training: createTrainingStore(db),
    usage: { marks: createMarksStore(db), totals: createTotalsStore(db) },
    ...fromWger(settings, db),
    recipePictures: loadRecipePictures(RECIPE_PICTURES_DIR, log),
    leagues: createLeagueStore(db, createDayStore(db)),
    goals: createGoalStore(db),
    erasing: createEraseStore(db),
    later: createLater(log),
    live,
    inviteLinkBase: settings.inviteLinkBase,
    androidCertFingerprints: settings.androidCertFingerprints,
    offer: settings.offer,
    log,
    trustRealIp: behindRailway(env),
    commit: commitOf(env.RAILWAY_GIT_COMMIT_SHA),
    now: () => new Date(),
    tuning: { turnsPerDay: settings.chatTurnsPerDay },
  };
}

/** The live streams: the chat's hub over the database's two statements, and the rooms' over what each person sees of one. */
function liveOf(db: ReturnType<typeof pgDb>): Live {
  const store = createLiveStore(db);
  const audience = createRoomAudience({ rooms: createTogetherStore(db), blocks: createBlockStore(db), now: () => new Date() });
  return { store, hub: createHub({ store, log, now: Date.now }), rooms: createRoomsHub({ audience, log }) };
}

function listen(settings: Settings, env: NodeJS.ProcessEnv): void {
  const pool = new pg.Pool({
    connectionString: settings.databaseUrl,
    max: POOL_MAX,
    connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
  });
  pool.on('error', (error) => log.error('database.fault', { kind: errorKindOf(error), sqlState: sqlStateOf(error) }));
  const db = pgDb(pool);
  const live = liveOf(db);
  const listener = pgListener({ log, newClient: pgClientOf(settings.databaseUrl) });
  listener.start(handlersOf(live));
  // Nothing calls Automatos at start: the first call is a person's POST /v1/consent, or a job.
  const deps = depsOf(settings, db, env, live);
  const server = createApp(deps).listen(settings.port, () => log.info('server.started', { count: settings.port }));
  server.on('error', (error) => {
    log.error('server.fault', { kind: errorKindOf(error) });
    process.exit(1);
  });
  const jobs = startJobs(deps);
  const stop = (): void => {
    log.info('server.stopping');
    clearInterval(jobs);
    live.rooms.stop();
    live.hub.stop(); // the open streams end now, so server.close() is not held up by them
    void listener.stop();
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
