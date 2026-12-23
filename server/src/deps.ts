// What the app is built from. main.ts makes the real ones; the tests make fakes at the edges (the
// database on an in-process Postgres, Clerk as a verifier with no network, Automatos as a fake
// fetch).

import type { Automatos } from './automatos/index.js';
import type { Catalogue } from './catalogue/client.js';
import type { FoodStore } from './catalogue/store.js';
import type { LibraryCopy } from './library/client.js';
import type { LibraryStore } from './library/store.js';
import type { RecipePictures } from './book/pictures.js';
import type { ChatStores } from './chat/stores.js';
import type { Clerk } from './clerk/index.js';
import type { ConsentStore } from './consent/store.js';
import type { DayStore } from './days/store.js';
import type { GroupStore } from './groups/store.js';
import type { InviteStore } from './invites/store.js';
import type { GoalStore } from './goals/store.js';
import type { Later } from './later.js';
import type { LeagueStore } from './leagues/store.js';
import type { Live } from './live/index.js';
import type { Logger } from './logger.js';
import type { ListedMove } from './moves/list.js';
import type { MoveStore } from './moves/store.js';
import type { Wger } from './moves/wger.js';
import type { Offer } from './offer.js';
import type { EraseStore } from './people/erase-store.js';
import type { Store } from './people/store.js';
import type { Expo } from './push/expo.js';
import type { PhotoStore } from './photos/store.js';
import type { PushStore } from './push/store.js';
import type { BlockStore } from './safety/blocks-store.js';
import type { ReportStore } from './safety/reports-store.js';
import type { Webhook } from './safety/webhook.js';
import type { WeightStore } from './weight/store.js';
import type { ActivityStore } from './activity/store.js';
import type { TrainingStore } from './training/store.js';
import type { MarksStore } from './usage/marks-store.js';
import type { TotalsStore } from './usage/totals-store.js';
import { DEFAULT_CHAT_TURNS_PER_DAY, type AgentIds } from './settings.js';

export type AppDeps = Readonly<{
  store: Store;
  consents: ConsentStore;
  groups: GroupStore;
  invites: InviteStore;
  /** The season's days: targets, dry-day answers and check-ins. */
  days: DayStore;
  /** The product's own Clerk application: the session token's check. */
  clerk: Clerk;
  /** The one caller of Automatos, with the server key. */
  automatos: Automatos;
  /** The coaches' threads and turns, the event lines, the room, the pint presses and the round-up. */
  chat: ChatStores;
  /** The coaches' agents in Automatos: physio and sleep null while not set (chat/coaches.ts). */
  coaches: AgentIds;
  /** Push: the tokens, settings and log, and Expo's push service. */
  push: Readonly<{ store: PushStore; expo: Expo }>;
  /** Blocks and reports; the named contact's webhook when REPORTS_WEBHOOK_URL is set. */
  safety: Safety;
  /** Photos: their records and bytes; coachPhotos is COACH_PHOTOS (off unless set). */
  photos: Readonly<{ store: PhotoStore; coachPhotos: boolean }>;
  /** The shared percents of the weight board, in tenths (weight/store.ts). */
  weights: WeightStore;
  /** Steps and distance shared with a group: the switches and the weeks' totals (activity/store.ts). */
  activity: ActivityStore;
  /** Who has started a workout, for as long as their groups see it (training/store.ts). */
  training: TrainingStore;
  /** The weekly counts: the marks of a week and the totals they become. No route reads either (usage/). */
  usage: Readonly<{ marks: MarksStore; totals: TotalsStore }>;
  /** Pictures of the moves: the list read by eye, the copy kept, and wger, where they come from (moves/). */
  moves: Readonly<{ list: readonly ListedMove[]; store: MoveStore; wger: Wger }>;
  /** The library's recipe pictures, read from the image once at the start (book/pictures.ts). */
  recipePictures: RecipePictures;
  /** The food catalogue (PRD-005 US-506): the foods' values kept, and the copy they are read from,
   * null while CATALOGUE_URL is not set (catalogue/). */
  catalogue: Readonly<{ store: FoodStore; client: Catalogue | null }>;
  /** The moves library (PRD-006): what is kept of the copy's moves and pictures, and the copy they
   * are read from, null while CATALOGUE_URL is not set (library/). */
  library: Readonly<{ store: LibraryStore; copy: LibraryCopy | null }>;
  /** Leagues: their teams, who counts, the tables worked out live and the crowns' claims (leagues/store.ts). */
  leagues: LeagueStore;
  /** The group's goal and the figures its members add to it (goals/store.ts). */
  goals: GoalStore;
  /** The marks and the last step of a person's delete-all. */
  erasing: EraseStore;
  /** Work started after a route has answered. */
  later: Later;
  /** The live chat: this process's streams and the coaches' answering notice, and the streams of the rooms
   * people train in (src/live/). Left out, both `/live` routes answer 503 not_ready and nothing is told. */
  live?: Live;
  /** The https address invite links start with (INVITE_LINK_BASE_URL), no trailing slash. */
  inviteLinkBase: string;
  /** The Android app's signing certificates' SHA-256 (ANDROID_CERT_SHA256), for
   * /.well-known/assetlinks.json; empty when not set. */
  androidCertFingerprints: readonly string[];
  /** The other app the offer card names (OFFER_APP_*), or null (offer.ts). */
  offer: Offer | null;
  log: Logger;
  /** True behind Railway's edge: the per-address limit reads X-Real-IP. */
  trustRealIp: boolean;
  /** The running commit (RAILWAY_GIT_COMMIT_SHA when it looks like one), for /healthz; left out = null. */
  commit?: string | null;
  now: () => Date;
  /** A fresh request id; leave out for a random UUID. */
  newRequestId?: () => string;
  /** Leave out for the defaults below; the tests set small ones. */
  tuning?: Partial<Tuning>;
}>;

export type Safety = Readonly<{
  blocks: BlockStore;
  reports: ReportStore;
  webhook: Webhook | null;
  /** A person's reports in any hour (REPORTS_PER_HOUR). */
  reportsPerHour: number;
  /** Days a report is kept (REPORT_RETENTION_DAYS). */
  reportRetentionDays: number;
}>;

export type Tuning = Readonly<{
  /** Requests one signed-in person may send at once, and the time each one takes to come back. */
  personBurst: number;
  personRefillMs: number;
  /** Requests one address may send to the open routes in a window. */
  addressPerWindow: number;
  /** The same for the public website's files, in the same window: one view of it loads about thirty. */
  sitePerWindow: number;
  addressWindowMs: number;
  /** Refused sign-ins (401s) one address may have on /v1 in a window before it is held back. */
  refusalsPerWindow: number;
  refusalWindowMs: number;
  /** Wrong invite codes (404 invite_not_found) one person, and one address, may try in a window. */
  wrongCodesPerPerson: number;
  wrongCodesPerAddress: number;
  wrongCodeWindowMs: number;
  /** A person's coach turns in any 24 hours (CHAT_TURNS_PER_DAY). */
  turnsPerDay: number;
  /** Group posts one person may send at once, and the time each one takes to come back. */
  postBurst: number;
  postRefillMs: number;
  /** Writes to the settings, push-token, leave, block, report and delete-all routes, the same way. */
  writeBurst: number;
  writeRefillMs: number;
}>;

export const DEFAULT_TUNING: Tuning = Object.freeze({
  personBurst: 30,
  personRefillMs: 2000,
  addressPerWindow: 60,
  sitePerWindow: 1200,
  addressWindowMs: 60_000,
  refusalsPerWindow: 30,
  refusalWindowMs: 60_000,
  wrongCodesPerPerson: 10,
  wrongCodesPerAddress: 30,
  wrongCodeWindowMs: 15 * 60_000,
  turnsPerDay: DEFAULT_CHAT_TURNS_PER_DAY,
  postBurst: 20,
  postRefillMs: 3000,
  writeBurst: 10,
  writeRefillMs: 6000,
});

export function tuningOf(deps: Pick<AppDeps, 'tuning'>): Tuning {
  return { ...DEFAULT_TUNING, ...deps.tuning };
}

/** Enough for any body a route takes (the largest, POST /v1/groups, is well under 1 KB). */
export const BODY_LIMIT = '16kb';
/** Enough for a week's dinners or a programme (49,152 bytes as stored), on the routes that keep one. */
export const LONG_BODY_LIMIT = '64kb';
