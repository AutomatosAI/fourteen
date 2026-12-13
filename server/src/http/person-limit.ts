// A per-person limit on every signed-in route: a token bucket of `burst` requests, one coming back
// every `refillMs`. Every person will share the one Automatos server key and its limits, and the
// one Clerk secret key, so one person's loop must not spend everyone else's. Kept per Clerk user
// (it runs right after the sign-in check, before the person is looked up), in memory, one table
// per replica, at most `maxTracked` people: when full, the one heard from least recently is
// forgotten (they start with a full bucket again). Past it: 429 limit_reached, with Retry-After.

import type { NextFunction, Request, Response } from 'express';

import type { Logger } from '../logger.js';
import { MESSAGES } from '../strings.js';
import { clerkUserOf } from './auth.js';
import { Failure } from './failure.js';
import { requestIdOf } from './request-id.js';

export type PersonLimitOptions = Readonly<{
  burst: number;
  refillMs: number;
  maxTracked?: number;
  now: () => number;
  log: Logger;
}>;

export const MAX_TRACKED_PEOPLE = 10_000;
const MS_PER_SECOND = 1000;

type Bucket = Readonly<{ tokens: number; at: number }>;

/** The bucket as it stands at `at`, refilled for the time since it was last seen. */
function refilled(last: Bucket | undefined, at: number, options: PersonLimitOptions): number {
  if (last === undefined) return options.burst;
  return Math.min(options.burst, last.tokens + (at - last.at) / options.refillMs);
}

export function personLimit(options: PersonLimitOptions) {
  const buckets = new Map<string, Bucket>(); // least recently heard from first; owned by this limit
  const maxTracked = options.maxTracked ?? MAX_TRACKED_PEOPLE;
  const remember = (id: string, bucket: Bucket): void => {
    buckets.delete(id);
    const [oldest] = buckets.keys();
    if (buckets.size >= maxTracked && oldest !== undefined) buckets.delete(oldest);
    buckets.set(id, bucket);
  };
  return (_req: Request, res: Response, next: NextFunction): void => {
    const id = clerkUserOf(res);
    const at = options.now();
    const tokens = refilled(buckets.get(id), at, options);
    if (tokens < 1) {
      remember(id, { tokens, at });
      options.log.warn('limit.reached', { call: 'person', requestId: requestIdOf(res) });
      const waitSeconds = Math.max(1, Math.ceil(((1 - tokens) * options.refillMs) / MS_PER_SECOND));
      throw new Failure(429, 'limit_reached', MESSAGES.slowDown, waitSeconds);
    }
    remember(id, { tokens: tokens - 1, at });
    next();
  };
}
