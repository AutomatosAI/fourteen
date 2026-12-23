// An app's deps for a test that only builds the app (its routes, its headers): real stores on the
// test database, and a Clerk and an Automatos that refuse every call.

import { createAutomatos } from '../../automatos/index.js';
import { createChatStores } from '../../chat/stores.js';
import { createConsentStore } from '../../consent/store.js';
import { createDayStore } from '../../days/store.js';
import type { AppDeps } from '../../deps.js';
import { createGroupStore } from '../../groups/store.js';
import { createInviteStore } from '../../invites/store.js';
import { createLogger } from '../../logger.js';
import { createLater } from '../../later.js';
import { createMoveStore } from '../../moves/store.js';
import { NO_RECIPE_PICTURES } from '../../book/pictures.js';
import { createFoodStore } from '../../catalogue/store.js';
import { createLibraryStore } from '../../library/store.js';
import { createEraseStore } from '../../people/erase-store.js';
import { createActivityStore } from '../../activity/store.js';
import { createTrainingStore } from '../../training/store.js';
import { createMarksStore } from '../../usage/marks-store.js';
import { createTotalsStore } from '../../usage/totals-store.js';
import { createWeightStore } from '../../weight/store.js';
import { createGoalStore } from '../../goals/store.js';
import { createLeagueStore } from '../../leagues/store.js';
import { createStore } from '../../people/store.js';
import { createPostgresBlobs } from '../../photos/blobs.js';
import { createPhotoStore } from '../../photos/store.js';
import { createPushStore } from '../../push/store.js';
import { createBlockStore } from '../../safety/blocks-store.js';
import { createReportStore } from '../../safety/reports-store.js';
import { fakeExpo } from './fake-expo.js';
import { AUTOMATOS_URL, RETENTION_DAYS, TEST_AGENTS, TEST_SERVER_KEY } from './harness.js';
import type { TestDb } from './pglite-db.js';

export function bareDeps(db: TestDb): AppDeps {
  return {
    store: createStore(db),
    consents: createConsentStore(db),
    groups: createGroupStore(db),
    invites: createInviteStore(db),
    days: createDayStore(db),
    clerk: {
      userOfToken: () => Promise.reject(new Error('not in this test')),
      signedRecently: () => Promise.resolve(false),
      deleteUser: () => Promise.reject(new Error('not in this test')),
    },
    automatos: createAutomatos({
      apiUrl: AUTOMATOS_URL,
      serverKey: TEST_SERVER_KEY,
      retentionDays: RETENTION_DAYS,
      fetch: () => Promise.reject(new Error('not in this test')),
    }),
    chat: createChatStores(db),
    coaches: TEST_AGENTS,
    push: { store: createPushStore(db), expo: fakeExpo() },
    safety: {
      blocks: createBlockStore(db),
      reports: createReportStore(db),
      webhook: null,
      reportsPerHour: 10,
      reportRetentionDays: 90,
    },
    photos: { store: createPhotoStore(db, createPostgresBlobs(db)), coachPhotos: false },
    weights: createWeightStore(db),
    activity: createActivityStore(db),
    training: createTrainingStore(db),
    usage: { marks: createMarksStore(db), totals: createTotalsStore(db) },
    moves: { list: [], store: createMoveStore(db), wger: { exercise: () => Promise.reject(new Error('not in this test')) } },
    recipePictures: NO_RECIPE_PICTURES,
    catalogue: { store: createFoodStore(db), client: null },
    library: { store: createLibraryStore(db), copy: null },
    leagues: createLeagueStore(db, createDayStore(db)),
    goals: createGoalStore(db),
    erasing: createEraseStore(db),
    later: createLater(createLogger(() => undefined)),
    inviteLinkBase: 'https://fourteen.test',
    androidCertFingerprints: [],
    offer: null,
    log: createLogger(() => undefined),
    trustRealIp: false,
    now: () => new Date(),
  };
}
