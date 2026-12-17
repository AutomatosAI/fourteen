// A limit on wrong codes, on the three routes that take one (GET /v1/invites/{code},
// POST /v1/invites/{code}/join and POST /v1/leagues/join), counted together: `perPerson` wrong codes from one signed-in person, and `perAddress`
// from one address bucket (addresses.ts), in one fixed window. Past either, every code is answered
// 429 limit_reached, with Retry-After, until the window ends: a right one too, or guessing would go
// on. Each try is counted when it arrives and given back once it is answered with anything but a
// 404 (invite_not_found, league_not_found): so a good code counts nothing, while a try whose caller hangs up before
// the answer, or a burst sent all at once, is counted before any of it is looked up. Kept in
// memory, one table per replica, at most `maxTracked` buckets each (windows.ts), as the other limits.
// The log line holds the event, which side was full and the request id: never the code or the address.

import type { NextFunction, Request, Response } from 'express';

import type { Logger } from '../logger.js';
import { MESSAGES } from '../strings.js';
import { windowsOf, type Windows } from '../windows.js';
import { bucketOf, clientAddressOf } from './addresses.js';
import { clerkUserOf } from './auth.js';
import { Failure } from './failure.js';
import { requestIdOf } from './request-id.js';

export const MAX_TRACKED_WRONG_CODES = 10_000;
const NOT_FOUND = 404;

export type WrongCodeLimitOptions = Readonly<{
  perPerson: number;
  perAddress: number;
  windowMs: number;
  maxTracked?: number;
  trustRealIp: boolean;
  now: () => number;
  log: Logger;
}>;

type Side = Readonly<{ name: string; windows: Windows; key: (req: Request, res: Response) => string }>;

function sidesOf(options: WrongCodeLimitOptions): readonly Side[] {
  const maxTracked = options.maxTracked ?? MAX_TRACKED_WRONG_CODES;
  const windows = (perWindow: number): Windows => windowsOf({ perWindow, windowMs: options.windowMs, maxTracked });
  return [
    { name: 'wrong-codes-person', windows: windows(options.perPerson), key: (_req, res) => clerkUserOf(res) },
    {
      name: 'wrong-codes-address',
      windows: windows(options.perAddress),
      key: (req) => bucketOf(clientAddressOf(req, options.trustRealIp)),
    },
  ];
}

export function wrongCodeLimit(options: WrongCodeLimitOptions) {
  const sides = sidesOf(options);
  return (req: Request, res: Response, next: NextFunction): void => {
    const at = options.now();
    const keyed = sides.map((side) => ({ side, key: side.key(req, res) }));
    const full = keyed.find(({ side, key }) => side.windows.full(key, at));
    if (full !== undefined) {
      options.log.warn('limit.reached', { call: full.side.name, requestId: requestIdOf(res) });
      throw new Failure(429, 'limit_reached', MESSAGES.tooManyWrongCodes, full.side.windows.waitSeconds(full.key, at));
    }
    for (const { side, key } of keyed) side.windows.record(key, at);
    res.once('finish', () => {
      if (res.statusCode === NOT_FOUND) return;
      for (const { side, key } of keyed) side.windows.refund(key, at);
    });
    next();
  };
}
