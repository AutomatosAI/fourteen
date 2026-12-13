// A per-address limit on the open routes (the ones that take no sign-in): `perWindow` requests in
// one fixed window from one address bucket (addresses.ts), then 429 limit_reached until the window
// ends. Every request answered counts; a refused one does not. Kept in memory, one table per
// replica, at most `maxTracked` buckets (windows.ts).

import type { NextFunction, Request, Response } from 'express';

import type { Logger } from '../logger.js';
import { MESSAGES } from '../strings.js';
import { bucketOf, clientAddressOf } from './addresses.js';
import { Failure } from './failure.js';
import { requestIdOf } from './request-id.js';
import { windowsOf } from '../windows.js';

export type AddressLimitOptions = Readonly<{
  perWindow: number;
  windowMs: number;
  maxTracked?: number;
  /** True behind Railway's edge, where X-Real-IP is its own. */
  trustRealIp: boolean;
  now: () => number;
  log: Logger;
}>;

export const MAX_TRACKED_ADDRESSES = 10_000;

export function addressLimit(options: AddressLimitOptions) {
  const windows = windowsOf({
    perWindow: options.perWindow,
    windowMs: options.windowMs,
    maxTracked: options.maxTracked ?? MAX_TRACKED_ADDRESSES,
  });
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = bucketOf(clientAddressOf(req, options.trustRealIp));
    const at = options.now();
    if (windows.full(key, at)) {
      options.log.warn('limit.reached', { call: 'address', requestId: requestIdOf(res) });
      throw new Failure(429, 'limit_reached', MESSAGES.tooManyTries, windows.waitSeconds(key, at));
    }
    windows.record(key, at);
    next();
  };
}
