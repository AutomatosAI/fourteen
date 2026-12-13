// A per-address limit on refused sign-ins, in front of the token check on every /v1 route. An
// address bucket (addresses.ts: IPv6 by its /64, X-Real-IP only when trusted) with `perWindow`
// answers of 401 inside one window is answered 429 limit_reached, with Retry-After, until the
// window ends, UNLESS the request's own token verifies. So a signed-in person is never held back
// by refusals counted against their address (a shared wifi, or a forged X-Real-IP): the limit can
// slow the refused and never lock anyone out. Only 401s count, once the answer has finished; a
// 200, a 404 or a 429 counts nothing.
//
// With the address full, the token is checked here, once (auth.ts `tokenCheck`): a good one goes on
// with its Clerk user already known, so signedIn does not check it again. The check uses the same
// key-id limit as signedIn, and each request spends at most one unit of it:
// - a token naming a key id that has verified before (every real person's, between rotations) is
//   checked locally against the cached keys and spends nothing, so a flood cannot use the limit up
//   for them;
// - a token naming an unknown key id spends one unit, here or in signedIn, never both; once the
//   minute's units are spent, the answer is a server error (502), never 401 or 429, and Clerk is
//   not asked.
// Kept in memory, one table per replica, at most `maxTracked` buckets: when full, the one refused
// least recently is forgotten (windows.ts). The log line holds the event and the request id, never
// the address.

import type { NextFunction, Request, Response } from 'express';

import type { Logger } from '../logger.js';
import { MESSAGES } from '../strings.js';
import { bucketOf, clientAddressOf } from './addresses.js';
import { Failure } from './failure.js';
import { requestIdOf } from './request-id.js';
import { windowsOf } from '../windows.js';

export const MAX_TRACKED_REFUSALS = 10_000;
const UNAUTHORIZED = 401;

export type RefusalLimitOptions = Readonly<{
  perWindow: number;
  windowMs: number;
  maxTracked?: number;
  /** True behind Railway's edge, where X-Real-IP is its own. */
  trustRealIp: boolean;
  now: () => number;
  log: Logger;
  /** True when the request's token verifies (and records its Clerk user); auth.ts `tokenCheck`. */
  tokenVerifies: (req: Request, res: Response) => Promise<boolean>;
}>;

export function refusalLimit(options: RefusalLimitOptions) {
  const windows = windowsOf({
    perWindow: options.perWindow,
    windowMs: options.windowMs,
    maxTracked: options.maxTracked ?? MAX_TRACKED_REFUSALS,
  });
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const key = bucketOf(clientAddressOf(req, options.trustRealIp));
    const at = options.now();
    if (windows.full(key, at) && !(await options.tokenVerifies(req, res))) {
      options.log.warn('limit.reached', { call: 'refusals', requestId: requestIdOf(res) });
      throw new Failure(429, 'limit_reached', MESSAGES.tooManySignInTries, windows.waitSeconds(key, at));
    }
    res.once('finish', () => {
      if (res.statusCode === UNAUTHORIZED) windows.record(key, options.now());
    });
    next();
  };
}
