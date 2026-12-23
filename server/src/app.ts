// The Express app, built from its deps and never listening by itself (main.ts listens; the tests
// inject requests). In order: a request id, one log line per request, the JSON body parser with
// its limit (a route that keeps a longer body reads it itself: http/json-body.ts), the limit on refused sign-ins in front of /v1, the open routes behind the per-address
// limit (the health checks, the invite page, the legal pages and the two app-link files), the public
// website behind a wider limit of its own (one view of it is some thirty files), the /v1
// routes (routes/v1.ts) behind the sign-in check, the per-person limit, the guard that refuses a
// person whose delete-all has begun (all but DELETE /v1/me) and, where a route says so, the consent
// gate, a 404 for anything else, and the error handler that answers every failure in the one
// envelope (http/failure.ts).

import express, { type RequestHandler } from 'express';

import { tuningOf, type AppDeps } from './deps.js';
import { addressLimit } from './http/address-limit.js';
import { signedIn, tokenCheck } from './http/auth.js';
import { consentGate } from './http/consent-gate.js';
import { eraseGuard } from './http/erase-guard.js';
import { jsonBody, longBody } from './http/json-body.js';
import { errorHandler, unmatched } from './http/errors.js';
import { personLimit } from './http/person-limit.js';
import { refusalLimit } from './http/refusal-limit.js';
import { requestId } from './http/request-id.js';
import { requestLine } from './http/request-line.js';
import { wrongCodeLimit } from './http/wrong-code-limit.js';
import { healthz, readyz } from './routes/health.js';
import { invitePage } from './routes/invite-page.js';
import { LEGAL_PATHS } from './legal/words.js';
import { appleAppSiteAssociation, assetLinks } from './routes/app-links.js';
import { deleteAccountPage, privacyPage, termsPage } from './routes/legal-pages.js';
import { sendSiteFile, siteFiles } from './routes/site.js';
import { v1Routes, type V1Route } from './routes/v1.js';

function limitsOf(deps: AppDeps) {
  const tuning = tuningOf(deps);
  const now = (): number => deps.now().getTime();
  const perAddress = (perWindow: number): RequestHandler =>
    addressLimit({ perWindow, windowMs: tuning.addressWindowMs, trustRealIp: deps.trustRealIp, now, log: deps.log });
  return {
    open: perAddress(tuning.addressPerWindow),
    site: perAddress(tuning.sitePerWindow),
    person: personLimit({ burst: tuning.personBurst, refillMs: tuning.personRefillMs, now, log: deps.log }),
    refusals: refusalLimit({
      perWindow: tuning.refusalsPerWindow,
      windowMs: tuning.refusalWindowMs,
      trustRealIp: deps.trustRealIp,
      now,
      log: deps.log,
      tokenVerifies: tokenCheck(deps),
    }),
    wrongCodes: wrongCodeLimit({
      perPerson: tuning.wrongCodesPerPerson,
      perAddress: tuning.wrongCodesPerAddress,
      windowMs: tuning.wrongCodeWindowMs,
      trustRealIp: deps.trustRealIp,
      now,
      log: deps.log,
    }),
  };
}

type Limits = ReturnType<typeof limitsOf>;

/** What runs before a /v1 route's handler, in order. */
function chainOf(deps: AppDeps, limits: Limits, route: V1Route): RequestHandler[] {
  return [
    signedIn(deps),
    route.ownLimit ?? limits.person,
    eraseGuard(deps, { whileErasing: route.whileErasing === true }),
    ...(route.gated ? [consentGate(deps)] : []),
    ...(route.takesCode === true ? [limits.wrongCodes] : []),
    ...(route.before ?? []),
    ...(route.longBody === true ? [longBody()] : []),
    route.handler,
  ];
}

function mount(app: express.Express, route: V1Route, handlers: RequestHandler[]): void {
  const verb = route.method.toLowerCase() as Lowercase<V1Route['method']>;
  app.route(route.path)[verb](...handlers);
}

export function createApp(deps: AppDeps): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('etag', false);
  app.use(requestId(deps.newRequestId));
  app.use(requestLine(deps.log, deps.now));
  const routes = v1Routes(deps);
  app.use(jsonBody(routes));

  const limits = limitsOf(deps);
  // Refused sign-ins are limited per address in front of every /v1 route, unknown ones included.
  app.use('/v1', limits.refusals);

  app.get('/healthz', limits.open, healthz(deps));
  app.get('/readyz', limits.open, readyz(deps));
  app.get('/j/:code', limits.open, invitePage);
  app.get(LEGAL_PATHS.privacy, limits.open, privacyPage);
  app.get(LEGAL_PATHS.terms, limits.open, termsPage);
  app.get(LEGAL_PATHS.deleteAccount, limits.open, deleteAccountPage);
  app.get('/.well-known/assetlinks.json', limits.open, assetLinks(deps.androidCertFingerprints));
  app.get('/.well-known/apple-app-site-association', limits.open, appleAppSiteAssociation);
  for (const file of siteFiles(deps.inviteLinkBase)) app.get(file.path, limits.site, sendSiteFile(file));
  for (const route of routes) mount(app, route, chainOf(deps, limits, route));

  app.use(unmatched);
  app.use(errorHandler(deps.log));
  return app;
}
