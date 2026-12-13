// The whole server for a test: the real app and routes, the real store on PGlite, the real Clerk
// adapter around a fake verifyToken (no network), the log lines kept, and requests injected
// straight into the app (light-my-request): no port is opened.

import inject, { type InjectOptions, type Response as Injected } from 'light-my-request';

import { createApp } from '../../app.js';
import { fakeVerifier, type FakeVerifier } from '../../clerk/__tests__/support/fake-verifier.js';
import { createClerk, keyIds, type KeyIdLimits } from '../../clerk/index.js';
import type { AppDeps } from '../../deps.js';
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

export type HarnessOptions = Partial<Pick<AppDeps, 'trustRealIp' | 'tuning'>> &
  Readonly<{
    store?: Store;
    authorizedParties?: readonly string[];
    keyIdLimits?: KeyIdLimits;
  }>;

export type Harness = Readonly<{
  clerk: FakeVerifier;
  store: Store;
  logs: string[];
  clock: { now: Date };
  request: (options: InjectOptions) => Promise<Injected>;
}>;

export const bearer = (token: string): Record<string, string> => ({ authorization: `Bearer ${token}` });

export async function harness(db: TestDb, options: HarnessOptions = {}): Promise<Harness> {
  await db.reset();
  const store = options.store ?? createStore(db);
  const logs: string[] = [];
  const clock = { now: new Date('2026-12-13T10:00:00.000Z') };
  const clerk = fakeVerifier(() => clock.now.getTime());
  let ids = 0;
  const deps: AppDeps = {
    store,
    clerk: createClerk({
      secretKey: TEST_CLERK_KEY,
      authorizedParties: options.authorizedParties ?? [],
      verifyToken: clerk.verify,
      keyIds: keyIds(options.keyIdLimits),
      now: () => clock.now.getTime(),
    }),
    log: createLogger((line) => logs.push(line), () => clock.now),
    trustRealIp: options.trustRealIp ?? false,
    now: () => clock.now,
    newRequestId: () => `req-${++ids}`,
    ...(options.tuning === undefined ? {} : { tuning: options.tuning }),
  };
  const app = createApp(deps);
  const request = (injected: InjectOptions): Promise<Injected> => inject(app, injected);
  return { clerk, store, logs, clock, request };
}

/** The error envelope of an answer. */
export function errorOf(answer: Injected): Readonly<{ code: string; message: string; requestId: string }> {
  return (answer.json<{ error: { code: string; message: string; requestId: string } }>()).error;
}
