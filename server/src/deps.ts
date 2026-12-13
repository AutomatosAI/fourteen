// What the app is built from. main.ts makes the real ones; the tests make fakes at the edges (the
// database on an in-process Postgres, Clerk as a verifier with no network).

import type { Clerk } from './clerk/index.js';
import type { Logger } from './logger.js';
import type { Store } from './people/store.js';

export type AppDeps = Readonly<{
  store: Store;
  /** The product's own Clerk application: the session token's check. */
  clerk: Clerk;
  log: Logger;
  /** True behind Railway's edge: the per-address limit reads X-Real-IP. */
  trustRealIp: boolean;
  now: () => Date;
  /** A fresh request id; leave out for a random UUID. */
  newRequestId?: () => string;
  /** Leave out for the defaults below; the tests set small ones. */
  tuning?: Partial<Tuning>;
}>;

export type Tuning = Readonly<{
  /** Requests one signed-in person may send at once, and the time each one takes to come back. */
  personBurst: number;
  personRefillMs: number;
  /** Requests one address may send to the open routes in a window. */
  addressPerWindow: number;
  addressWindowMs: number;
  /** Refused sign-ins (401s) one address may have on /v1 in a window before it is held back. */
  refusalsPerWindow: number;
  refusalWindowMs: number;
}>;

export const DEFAULT_TUNING: Tuning = Object.freeze({
  personBurst: 30,
  personRefillMs: 2000,
  addressPerWindow: 60,
  addressWindowMs: 60_000,
  refusalsPerWindow: 30,
  refusalWindowMs: 60_000,
});

export function tuningOf(deps: AppDeps): Tuning {
  return { ...DEFAULT_TUNING, ...deps.tuning };
}

/** Enough for any body a route takes today (none do yet). A route that needs more says so. */
export const BODY_LIMIT = '16kb';
