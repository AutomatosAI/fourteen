// The whole server for a test: the real app and routes, the real stores on PGlite, the real Clerk
// adapter around a fake verifyToken (no network), the real Automatos client around a fake fetch (no
// network), the log lines kept, and requests injected straight into the app (light-my-request): no
// port is opened.

import inject, { type InjectOptions, type Response as Injected } from 'light-my-request';

import { createApp } from '../../app.js';
import { fakeCore, type FakeCore } from '../../automatos/__tests__/support/fake-core.js';
import { createAutomatos, type StreamLimits, type Timers } from '../../automatos/index.js';
import { runRoundUps } from '../../chat/round-up.js';
import { runJobs } from '../../jobs.js';
import { createLater } from '../../later.js';
import { createMoveStore } from '../../moves/store.js';
import { NO_RECIPE_PICTURES, type RecipePictures } from '../../book/pictures.js';
import { createFoodStore } from '../../catalogue/store.js';
import type { Catalogue } from '../../catalogue/client.js';
import type { LibraryCopy } from '../../library/client.js';
import { createLibraryStore } from '../../library/store.js';
import { createHub, createLiveStore, createRoomsHub, type HubTuning } from '../../live/index.js';
import { createRoomAudience } from '../../together/live-view.js';
import { createTogetherStore } from '../../together/store.js';
import { createEraseStore } from '../../people/erase-store.js';
import { createActivityStore } from '../../activity/store.js';
import { createTrainingStore } from '../../training/store.js';
import { createMarksStore } from '../../usage/marks-store.js';
import { createTotalsStore } from '../../usage/totals-store.js';
import { createWeightStore } from '../../weight/store.js';
import { createGoalStore } from '../../goals/store.js';
import { createLeagueStore } from '../../leagues/store.js';
import { createPostgresBlobs } from '../../photos/blobs.js';
import { createPhotoStore } from '../../photos/store.js';
import { createPushStore } from '../../push/store.js';
import { createBlockStore } from '../../safety/blocks-store.js';
import { createReportStore } from '../../safety/reports-store.js';
import type { ReportNotice } from '../../safety/webhook.js';
import { fakeExpo, type FakeExpo } from './fake-expo.js';
import { createChatStores } from '../../chat/stores.js';
import { fakeVerifier, type FakeVerifier } from '../../clerk/__tests__/support/fake-verifier.js';
import { createClerk, keyIds, type KeyIdLimits } from '../../clerk/index.js';
import { createConsentStore } from '../../consent/store.js';
import { createDayStore } from '../../days/store.js';
import type { AppDeps } from '../../deps.js';
import type { AgentIds } from '../../settings.js';
import { createGroupStore } from '../../groups/store.js';
import { createInviteStore } from '../../invites/store.js';
import { createLogger } from '../../logger.js';
import { createStore, type Store } from '../../people/store.js';
import type { TestDb } from './pglite-db.js';

/** A Clerk secret key's shape, made here so no key-shaped text is in the repository. */
export const TEST_CLERK_KEY = ['sk', 'test', 'c'.repeat(40)].join('_');
/** An Automatos server key's shape, made the same way. */
export const TEST_SERVER_KEY = ['ak', 'srv', 'f'.repeat(64)].join('_');
/** A Clerk webhook signing secret's shape (`whsec_` and base64), made the same way. */
export const TEST_WEBHOOK_SECRET = ['whsec', Buffer.from('fourteen-test-webhook-secret').toString('base64')].join('_');
export const APP_ORIGIN = 'https://app.fourteen.test';
export const AUTOMATOS_URL = 'https://api.automatos.test';
export const INVITE_BASE = 'https://fourteen.test';
export const RETENTION_DAYS = 400;
/** The Automatos client's time limit in the tests: short, so a hanging core fails fast. */
export const TEST_AUTOMATOS_TIMEOUT_MS = 50;
/** The coaches' agents (public ids, as Studio shows them): the three always there, with Physio and
 * Sleep not set, as a server is before their settings are; FIVE_AGENTS sets them. */
export const TEST_AGENTS: AgentIds = Object.freeze({
  auto: '5b0c9a3e-1f2d-4c6b-9e8a-7d6c5b4a3f21',
  trainer: '6c1d0b4f-2e3a-4d7c-8f9b-8e7d6c5b4a32',
  chef: '7d2e1c5a-3f4b-4e8d-9a0c-9f8e7d6c5b43',
  physio: null,
  sleep: null,
});
export const FIVE_AGENTS: AgentIds = Object.freeze({
  ...TEST_AGENTS,
  physio: '8e3f2d6b-4a5c-4f9e-8b1d-0a9f8e7d6c54',
  sleep: '9f4a3e7c-5b6d-4a0f-9c2e-1b0a9f8e7d65',
});

export type HarnessOptions = Partial<
  Pick<AppDeps, 'trustRealIp' | 'tuning' | 'androidCertFingerprints' | 'offer' | 'coaches' | 'commit'>
> &
  Readonly<{
    store?: Store;
    authorizedParties?: readonly string[];
    keyIdLimits?: KeyIdLimits;
    /** The stream's waits; a test drives them (no real timer). */
    timers?: Timers;
    streamLimits?: StreamLimits;
    /** COACH_PHOTOS; off unless set. */
    coachPhotos?: boolean;
    /** The moves with a picture and the wger they come from; an empty list, and no wger, unless set. */
    moves?: Partial<Pick<AppDeps['moves'], 'list' | 'wger'>>;
    /** The library's recipe pictures; none unless set. */
    recipePictures?: RecipePictures;
    /** The food catalogue's copy; none (CATALOGUE_URL not set) unless set. */
    catalogue?: Catalogue;
    /** The moves library's copy; none (CATALOGUE_URL not set) unless set. */
    library?: LibraryCopy;
    /** A person's reports an hour (REPORTS_PER_HOUR); 10 unless set. */
    reportsPerHour?: number;
    /** The live chat's hub tuning; its wakes are 1 ms apart unless set. */
    liveTuning?: Partial<HubTuning>;
    /** Changes the deps the app is made with: a test puts a step between two of a route's calls. */
    around?: (deps: AppDeps) => AppDeps;
  }>;

/** Clerk's Backend API as delete all uses it, faked: the users deleted, and a switch to fail. */
export type FakeClerkUsers = { deleted: string[]; failing: boolean; gone: Set<string> };

/** The reports webhook, faked: the notices posted. */
export type FakeWebhook = { posted: ReportNotice[]; failing: boolean };

export type Harness = Readonly<{
  clerk: FakeVerifier;
  core: FakeCore;
  store: Store;
  logs: string[];
  clock: { now: Date };
  deps: AppDeps;
  request: (options: InjectOptions) => Promise<Injected>;
  /** One run of the round-up job at the clock's time. */
  roundUps: () => Promise<void>;
  /** One run of every job at the clock's time. */
  jobs: () => Promise<void>;
  /** Waits for the work routes started after their answers (pushes, the room, the webhook). */
  idle: () => Promise<void>;
  expo: FakeExpo;
  clerkUsers: FakeClerkUsers;
  webhook: FakeWebhook;
}>;

/** The Android app's certificates the test sets; none unless it does. */
const certificatesOf = (options: HarnessOptions): readonly string[] => options.androidCertFingerprints ?? [];
/** What the host tells the server: behind Railway's edge, and the commit it runs. */
const hostOf = (options: HarnessOptions): Pick<AppDeps, 'trustRealIp' | 'commit'> => ({
  trustRealIp: options.trustRealIp ?? false,
  ...(options.commit === undefined ? {} : { commit: options.commit }),
});

/** The coaches' agents, the offer and the recipe pictures the test sets: the three coaches, no offer and
 * no picture unless it does. */
const settingsOf = (options: HarnessOptions): Pick<AppDeps, 'coaches' | 'offer' | 'recipePictures'> => ({
  coaches: options.coaches ?? TEST_AGENTS,
  offer: options.offer ?? null,
  recipePictures: options.recipePictures ?? NO_RECIPE_PICTURES,
});

/** The pictures of the moves the test sets: none, and a wger that answers nothing, unless it does. */
const movesOf = (options: HarnessOptions, db: TestDb): AppDeps['moves'] => ({
  list: options.moves?.list ?? [],
  store: createMoveStore(db),
  wger: options.moves?.wger ?? { exercise: () => Promise.reject(new Error('no wger in this test')) },
});

/** The moves library the test sets: its store, and no copy (CATALOGUE_URL not set) unless it does. */
const libraryOf = (options: HarnessOptions, db: TestDb): AppDeps['library'] => ({
  store: createLibraryStore(db),
  copy: options.library ?? null,
});

export const bearer = (token: string): Record<string, string> => ({ authorization: `Bearer ${token}` });

export async function harness(db: TestDb, options: HarnessOptions = {}): Promise<Harness> {
  await db.reset();
  const store = options.store ?? createStore(db);
  const logs: string[] = [];
  const clock = { now: new Date('2026-12-13T10:00:00.000Z') };
  const clerk = fakeVerifier(() => clock.now.getTime());
  const core = fakeCore();
  const expo = fakeExpo();
  const clerkUsers: FakeClerkUsers = { deleted: [], failing: false, gone: new Set() };
  const webhook: FakeWebhook = { posted: [], failing: false };
  const log = createLogger((line) => logs.push(line), () => clock.now);
  let ids = 0;
  const liveStore = createLiveStore(db);
  const liveHub = createHub({ store: liveStore, log, now: () => clock.now.getTime(), tuning: { coalesceMs: 1, ...options.liveTuning } });
  const audience = createRoomAudience({ rooms: createTogetherStore(db), blocks: createBlockStore(db), now: () => clock.now });
  const rooms = createRoomsHub({ audience, log, tuning: { coalesceMs: 1, ...options.liveTuning } });
  const deps: AppDeps = {
    store,
    consents: createConsentStore(db),
    groups: createGroupStore(db),
    invites: createInviteStore(db),
    days: createDayStore(db),
    clerk: createClerk({
      secretKey: TEST_CLERK_KEY,
      authorizedParties: options.authorizedParties ?? [],
      verifyToken: clerk.verify,
      keyIds: keyIds(options.keyIdLimits),
      now: () => clock.now.getTime(),
      deleteUser: (clerkUserId) => {
        if (clerkUsers.failing) return Promise.reject(new Error('Clerk is down'));
        if (clerkUsers.gone.has(clerkUserId)) return Promise.reject(Object.assign(new Error('Not found'), { status: 404 }));
        clerkUsers.deleted.push(clerkUserId);
        return Promise.resolve({});
      },
    }),
    automatos: createAutomatos({
      apiUrl: AUTOMATOS_URL,
      serverKey: TEST_SERVER_KEY,
      retentionDays: RETENTION_DAYS,
      fetch: core.fetch,
      timeoutMs: TEST_AUTOMATOS_TIMEOUT_MS,
      ...(options.timers === undefined ? {} : { timers: options.timers }),
      ...(options.streamLimits === undefined ? {} : { streamLimits: options.streamLimits }),
    }),
    chat: createChatStores(db),
    ...settingsOf(options),
    push: { store: createPushStore(db), expo },
    safety: {
      blocks: createBlockStore(db),
      reports: createReportStore(db),
      webhook: {
        post: (notice) => {
          if (webhook.failing) return Promise.reject(new Error('webhook down'));
          webhook.posted.push(notice);
          return Promise.resolve();
        },
      },
      reportsPerHour: options.reportsPerHour ?? 10,
      reportRetentionDays: 90,
    },
    photos: { store: createPhotoStore(db, createPostgresBlobs(db)), coachPhotos: options.coachPhotos === true },
    weights: createWeightStore(db),
    activity: createActivityStore(db),
    training: createTrainingStore(db),
    usage: { marks: createMarksStore(db), totals: createTotalsStore(db) },
    moves: movesOf(options, db),
    catalogue: { store: createFoodStore(db), client: options.catalogue ?? null },
    library: libraryOf(options, db),
    leagues: createLeagueStore(db, createDayStore(db)),
    goals: createGoalStore(db),
    erasing: createEraseStore(db),
    later: createLater(log),
    live: { store: liveStore, hub: liveHub, rooms },
    inviteLinkBase: INVITE_BASE,
    androidCertFingerprints: certificatesOf(options),
    log,
    ...hostOf(options),
    now: () => clock.now,
    newRequestId: () => `req-${++ids}`,
    ...(options.tuning === undefined ? {} : { tuning: options.tuning }),
  };
  const app = createApp(options.around === undefined ? deps : options.around(deps));
  const request = (injected: InjectOptions): Promise<Injected> => inject(app, injected);
  const roundUps = (): Promise<void> => runRoundUps(deps, clock.now);
  const jobs = (): Promise<void> => runJobs(deps, clock.now);
  return { clerk, core, store, logs, clock, deps, request, roundUps, jobs, idle: deps.later.idle, expo, clerkUsers, webhook };
}

/** The error envelope of an answer. */
export function errorOf(answer: Injected): Readonly<{ code: string; message: string; requestId: string }> {
  return (answer.json<{ error: { code: string; message: string; requestId: string } }>()).error;
}
