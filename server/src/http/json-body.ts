// The JSON body parsers. Every route takes a body up to BODY_LIMIT, read before anything else. The few
// that keep a longer one (a week's dinners, a programme: `longBody` in routes/v1.ts) read up to
// LONG_BODY_LIMIT, and only once the caller is signed in and within their limits, so nobody else can
// have the server read that much.

import express, { type Request, type RequestHandler } from 'express';

import { BODY_LIMIT, LONG_BODY_LIMIT } from '../deps.js';

type Route = Readonly<{ method: string; path: string; longBody?: true }>;

/** The route's own parser, for its place in the chain. */
export const longBody = (): RequestHandler => express.json({ limit: LONG_BODY_LIMIT });

/** Whether the request is for the route, by its segments (`:name` is any one). One it misses (an odd
 * spelling Express still takes) is only held to the shorter limit. */
function isFor(req: Request, route: Route): boolean {
  const asked = req.path.split('/');
  const segments = route.path.split('/');
  return req.method === route.method && asked.length === segments.length && segments.every((one, at) => one.startsWith(':') || one === asked[at]);
}

/** The parser in front of every route, which leaves a long-body route's body to its own. */
export function jsonBody(routes: readonly Route[]): RequestHandler {
  const long = routes.filter((route) => route.longBody === true);
  const parse = express.json({ limit: BODY_LIMIT });
  return (req, res, next) => {
    if (long.some((route) => isFor(req, route))) next();
    else parse(req, res, next);
  };
}
