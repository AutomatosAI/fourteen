// The handler of a route the contract names (docs/api.md) and nothing answers yet: 503 not_ready, as a
// server that cannot reach its records says it. It is in the manifest and behind the consent gate like
// any other, so the app can be built against it.

import type { RequestHandler } from 'express';

import { notReady } from './failure.js';

export const notBuilt: RequestHandler = () => {
  throw notReady();
};
