// The last handler: every failure leaves in the one envelope (failure.ts). A Failure is answered
// as it is. A body the JSON parser turned away is invalid_request, logged by its type only (its
// message can quote the body). A path the router cannot decode (a broken %-escape, such as
// /j/%ZZ) is invalid_request too: the router throws it while matching, before any route runs. A
// person that would be made for an account whose data was deleted is 401 (people/erased.ts); a write
// to a membership that ended while it was in flight is 404 no_group (groups/current-member.ts).
// Anything else is a 500 server_error, logged by its class only:
// Express's own handler would print the stack, so it is never reached.

import type { NextFunction, Request, Response } from 'express';

import { errorKindOf, type Logger } from '../logger.js';
import { MESSAGES } from '../strings.js';
import { AccountErased } from '../people/erased.js';
import { MembershipEnded } from '../groups/current-member.js';
import { Failure, internalError, noGroup, notFound, sendFailure, unauthorized } from './failure.js';
import { requestIdOf } from './request-id.js';
import { routeOf } from './request-line.js';

type BodyError = Readonly<{ type?: unknown; status?: unknown; statusCode?: unknown }>;

const BODY_MESSAGES: Readonly<Record<string, string>> = {
  'entity.parse.failed': MESSAGES.notJson,
  'entity.too.large': MESSAGES.tooLarge,
};

/** body-parser's refusal of a body (any 4xx it throws), with its type for the log; else null. */
export function bodyRefusal(error: unknown): Readonly<{ failure: Failure; type: string }> | null {
  const { type, status, statusCode } = (error ?? {}) as BodyError;
  const code = typeof status === 'number' ? status : statusCode;
  if (typeof type !== 'string' || typeof code !== 'number' || code < 400 || code > 499) return null;
  const message = BODY_MESSAGES[type] ?? MESSAGES.badBody;
  return { failure: new Failure(400, 'invalid_request', message), type };
}

function failureOf(log: Logger, error: unknown, req: Request, res: Response): Failure {
  if (error instanceof Failure) return error;
  const fields = { requestId: requestIdOf(res), method: req.method, route: routeOf(req) };
  const refused = bodyRefusal(error);
  if (refused !== null) {
    log.warn('request.refused', { ...fields, kind: refused.type });
    return refused.failure;
  }
  if (error instanceof AccountErased) {
    log.info('token.refused', { call: 'verify', kind: 'erased', requestId: fields.requestId });
    return unauthorized();
  }
  if (error instanceof MembershipEnded) return noGroup();
  if (error instanceof URIError) {
    log.warn('request.refused', { ...fields, kind: 'undecodable-path' });
    return new Failure(400, 'invalid_request', MESSAGES.badAddress);
  }
  log.error('request.failed', { ...fields, kind: errorKindOf(error) });
  return internalError();
}

/** No route matched: a 404 in the same envelope. */
export function unmatched(): never {
  throw notFound();
}

export function errorHandler(log: Logger) {
  return (error: unknown, req: Request, res: Response, _next: NextFunction): void => {
    const failure = failureOf(log, error, req, res);
    if (res.headersSent) {
      res.destroy();
      return;
    }
    sendFailure(res, failure);
  };
}
