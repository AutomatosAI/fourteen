// The library's recipe pictures (PRD-009 US-901; docs/api.md, "A recipe's picture"), signed in and
// behind the consent gate. Nothing here answers yet: 503 not_ready until it is built
// (http/not-built.ts). Its id and what a row carries are book/picture-schemas.ts.
//
// GET /v1/book/library/pictures/{id}   the JPEG, large or small, by the hash of its bytes

import type { AppDeps } from '../deps.js';
import { notBuilt } from '../http/not-built.js';
import type { V1Route } from './v1.js';

export function recipePictureRoutes(_deps: AppDeps): readonly V1Route[] {
  return [{ method: 'GET', path: '/v1/book/library/pictures/:id', gated: true, handler: notBuilt }];
}
