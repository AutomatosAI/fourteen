// The library's recipe pictures (PRD-009 US-901; docs/api.md, "A recipe's picture"), signed in and
// behind the consent gate. Its id and what a row carries are book/picture-schemas.ts; the pictures
// are read once at the start (book/pictures.ts), so no request names a file. One may be kept for
// good: it is about no person, and an id is the same bytes always.
//
// It has a limit of its own in place of the one on every route: a list shows a small picture for each of
// the library's recipes, and reading them must not use up what the person's other calls need.
//
// GET /v1/book/library/pictures/{id}   the JPEG, large or small, by the hash of its bytes

import type { Request, RequestHandler, Response } from 'express';

import { recipePictureId } from '../book/picture-schemas.js';
import type { AppDeps } from '../deps.js';
import { Failure } from '../http/failure.js';
import { personLimit } from '../http/person-limit.js';
import type { V1Route } from './v1.js';

type Deps = Pick<AppDeps, 'recipePictures'>;

/** Pictures one person may ask for at once, and the time each takes to come back: twice the library and more. */
export const PICTURES_BURST = 120;
const PICTURE_REFILL_MS = 250;
const KEEP_FOR_GOOD = 'private, max-age=31536000, immutable';

export function getRecipePicture(deps: Deps): RequestHandler {
  return (req: Request, res: Response): void => {
    const id = recipePictureId.safeParse(req.params.id);
    const bytes = id.success ? deps.recipePictures.bytes(id.data) : null;
    if (bytes === null) throw new Failure(404, 'picture_not_found', "That picture isn't here.");
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', KEEP_FOR_GOOD);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'");
    res.status(200).end(bytes);
  };
}

export function recipePictureRoutes(deps: AppDeps): readonly V1Route[] {
  const ownLimit = personLimit({ burst: PICTURES_BURST, refillMs: PICTURE_REFILL_MS, now: () => deps.now().getTime(), log: deps.log });
  return [{ method: 'GET', path: '/v1/book/library/pictures/:id', gated: true, ownLimit, handler: getRecipePicture(deps) }];
}
