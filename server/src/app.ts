// The Express app, built from its deps and never listening by itself (main.ts listens; the tests
// inject requests). In order: a request id, one log line per request, the JSON body parser with
// its limit, the limit on refused sign-ins in front of /v1, the open routes behind the per-address
// limit, the signed-in routes behind the sign-in check and the per-person limit, a 404 for anything
// else, and the error handler that answers every failure in the one envelope (http/failure.ts).

import express from 'express';

import { BODY_LIMIT, tuningOf, type AppDeps } from './deps.js';
import { addressLimit } from './http/address-limit.js';
import { signedIn, tokenCheck } from './http/auth.js';
import { errorHandler, unmatched } from './http/errors.js';
import { personLimit } from './http/person-limit.js';
import { refusalLimit } from './http/refusal-limit.js';
import { requestId } from './http/request-id.js';
import { requestLine } from './http/request-line.js';
import { healthz, readyz } from './routes/health.js';
import { getMe } from './routes/me.js';

function limitsOf(deps: AppDeps) {
  const tuning = tuningOf(deps);
  const now = (): number => deps.now().getTime();
  return {
    open: addressLimit({
      perWindow: tuning.addressPerWindow,
      windowMs: tuning.addressWindowMs,
      trustRealIp: deps.trustRealIp,
      now,
      log: deps.log,
    }),
    person: personLimit({ burst: tuning.personBurst, refillMs: tuning.personRefillMs, now, log: deps.log }),
    refusals: refusalLimit({
      perWindow: tuning.refusalsPerWindow,
      windowMs: tuning.refusalWindowMs,
      trustRealIp: deps.trustRealIp,
      now,
      log: deps.log,
      tokenVerifies: tokenCheck(deps),
    }),
  };
}

export function createApp(deps: AppDeps): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('etag', false);
  app.use(requestId(deps.newRequestId));
  app.use(requestLine(deps.log, deps.now));
  app.use(express.json({ limit: BODY_LIMIT }));

  const { open, person, refusals } = limitsOf(deps);
  const signed = [signedIn(deps), person];
  // Refused sign-ins are limited per address in front of every /v1 route, unknown ones included.
  app.use('/v1', refusals);

  app.get('/healthz', open, healthz);
  app.get('/readyz', open, readyz(deps));
  app.get('/v1/me', signed, getMe(deps));

  app.use(unmatched);
  app.use(errorHandler(deps.log));
  return app;
}
