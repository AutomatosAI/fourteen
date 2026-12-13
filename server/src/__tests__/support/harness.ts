// The whole server for a test: the real app and routes, the real stores on PGlite, the real Clerk
// adapter around a fake verifyToken (no network), the real Automatos client around a fake fetch (no
// network), the log lines kept, and requests injected straight into the app (light-my-request): no
// port is opened.

import inject, { type InjectOptions, type Response as Injected } from 'light-my-request';

import { createApp } from '../../app.js';
import { fakeCore, type FakeCore } from '../../automatos/__tests__/support/fake-core.js';
import { createAutomatos, type StreamLimits, type Timers } from '../../automatos/index.js';
import { runRoundUps } from '../../chat/round-up.js';
import { createChatStores } from '../../chat/stores.js';
import { fakeVerifier, type FakeVerifier } from '../../clerk/__tests__/support/fake-verifier.js';
import { createClerk, keyIds, type KeyIdLimits } from '../../clerk/index.js';
import { createConsentStore } from '../../consent/store.js';
import { createDayStore } from '../../days/store.js';
import type { AppDeps } from '../../deps.js';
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
/** The three coaches' agents (public ids, as Studio shows them). */
export const TEST_AGENTS = Object.freeze({
  auto: '5b0c9a3e-1f2d-4c6b-9e8a-7d6c5b4a3f21',
  trainer: '6c1d0b4f-2e3a-4d7c-8f9b-8e7d6c5b4a32',
  chef: '7d2e1c5a-3f4b-4e8d-9a0c-9f8e7d6c5b43',
});

export type HarnessOptions = Partial<Pick<AppDeps, 'trustRealIp' | 'tuning'>> &
  Readonly<{
    store?: Store;
    authorizedParties?: readonly string[];
    keyIdLimits?: KeyIdLimits;
    /** The stream's waits; a test drives them (no real timer). */
    timers?: Timers;
    streamLimits?: StreamLimits;
  }>;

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
}>;

export const bearer = (token: string): Record<string, string> => ({ authorization: `Bearer ${token}` });

export async function harness(db: TestDb, options: HarnessOptions = {}): Promise<Harness> {
  await db.reset();
  const store = options.store ?? createStore(db);
  const logs: string[] = [];
  const clock = { now: new Date('2026-12-13T10:00:00.000Z') };
  const clerk = fakeVerifier(() => clock.now.getTime());
  const core = fakeCore();
  let ids = 0;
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
    coaches: TEST_AGENTS,
    inviteLinkBase: INVITE_BASE,
    log: createLogger((line) => logs.push(line), () => clock.now),
    trustRealIp: options.trustRealIp ?? false,
    now: () => clock.now,
    newRequestId: () => `req-${++ids}`,
    ...(options.tuning === undefined ? {} : { tuning: options.tuning }),
  };
  const app = createApp(deps);
  const request = (injected: InjectOptions): Promise<Injected> => inject(app, injected);
  const roundUps = (): Promise<void> => runRoundUps(deps, clock.now);
  return { clerk, core, store, logs, clock, deps, request, roundUps };
}

/** The error envelope of an answer. */
export function errorOf(answer: Injected): Readonly<{ code: string; message: string; requestId: string }> {
  return (answer.json<{ error: { code: string; message: string; requestId: string } }>()).error;
}
