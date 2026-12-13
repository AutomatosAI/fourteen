// A request id on every request: made here (a random UUID), never taken from the caller, so a log
// line never carries a header value. It goes back in X-Request-Id, in every error envelope and in
// every log line about the request, so one report from a person can be matched to the server's
// lines.

import { randomUUID } from 'node:crypto';

import type { NextFunction, Request, Response } from 'express';

export const REQUEST_ID_HEADER = 'X-Request-Id';
const UNKNOWN = 'unknown';

type Locals = { requestId?: string };

export function requestId(newId: () => string = randomUUID) {
  return (_req: Request, res: Response, next: NextFunction): void => {
    const id = newId();
    (res.locals as Locals).requestId = id;
    res.setHeader(REQUEST_ID_HEADER, id);
    next();
  };
}

/** The request's id, put there by `requestId`; 'unknown' before it has run. */
export function requestIdOf(res: Response): string {
  return (res.locals as Locals).requestId ?? UNKNOWN;
}
