// One log line per request, once it is answered: the request id, the method, the route's pattern
// (never the address as sent, never a query, a header or a body), the status and the time taken.

import type { NextFunction, Request, Response } from 'express';

import type { Logger } from '../logger.js';
import { requestIdOf } from './request-id.js';

const UNMATCHED = 'unmatched';

/** The matched route's pattern ('/v1/me'), or 'unmatched'. */
export function routeOf(req: Request): string {
  const route = (req.route as { path?: unknown } | undefined)?.path;
  return typeof route === 'string' ? route : UNMATCHED;
}

export function requestLine(log: Logger, now: () => Date) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const startedAt = now().getTime();
    res.once('close', () => {
      log.info('request', {
        requestId: requestIdOf(res),
        method: req.method,
        route: routeOf(req),
        status: res.statusCode,
        ms: now().getTime() - startedAt,
      });
    });
    next();
  };
}
