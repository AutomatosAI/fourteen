// The moves library (PRD-006; docs/api.md, "The moves library"), signed in and behind the consent
// gate. Its moves are no person's, so no group is named and nothing of the caller is read or kept.
//
// POST /v1/moves/library/search   { search, muscle, kit, from } → a page of moves (a body, not a
//                                 query: the search is the person's own words, which belong in no
//                                 address)
// GET  /v1/moves/library/filters  the muscles and the kit there are to filter by
// GET  /v1/moves/library/{id}     one move: its picture, steps, muscles and kit, each with its credit
//
// Each answers from what this server keeps (library/job.ts). Opening a move whose picture is not kept
// yet reads it from Fourteen's own copy of wger then, checks it and keeps it; a picture that cannot be
// read leaves the move without one, and it is asked for again next time. Its bytes are served by
// GET /v1/moves/pictures/{id}, as the checked list's are.

import type { Request, Response } from 'express';
import { z } from 'zod';

import type { AppDeps } from '../deps.js';
import { bodyOf } from '../http/body.js';
import { notFound } from '../http/failure.js';
import { MOVE_NAME_MAX, moveKeyOf } from '../moves/list.js';
import { credited } from '../moves/routes.js';
import { WgerError } from '../moves/transport.js';
import { LABEL_MAX } from './read.js';
import type { KeptLibraryMove, PictureShape } from './reads.js';

/** Moves a page of the search holds. */
export const SEARCH_PAGE = 40;
/** Past this, a search is too far down to page through. */
export const FROM_MAX = 5000;
const EXERCISE_MAX = 2_147_483_647;

const label = z.string().refine((value) => value.trim() !== '' && [...value].length <= LABEL_MAX);
const SearchBody = z.strictObject({
  search: z.string().refine((value) => [...value].length <= MOVE_NAME_MAX).nullable().default(null),
  muscle: label.nullable().default(null),
  kit: label.nullable().default(null),
  from: z.number().int().min(0).max(FROM_MAX).default(0),
});
const MoveId = z.string().regex(/^[1-9]\d{0,9}$/u).transform(Number).refine((id) => id <= EXERCISE_MAX);

type Deps = Pick<AppDeps, 'library' | 'log' | 'now'>;

export function postLibrarySearch(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const { search, muscle, kit, from } = bodyOf(SearchBody, req);
    const words = search === null ? '' : moveKeyOf(search);
    const found = await deps.library.store.search({ words: words === '' ? null : words, muscle, kit, from, take: SEARCH_PAGE });
    res.status(200).json({ moves: found.moves, next: found.more ? from + found.moves.length : null });
  };
}

export function getLibraryFilters(deps: Deps) {
  return async (_req: Request, res: Response): Promise<void> => {
    res.status(200).json(await deps.library.store.filters());
  };
}

/** The move's picture as kept, or read from the copy now and kept; null when there is none to show. */
async function pictureFor(deps: Deps, move: KeptLibraryMove): Promise<PictureShape | null> {
  const { store, copy } = deps.library;
  if (move.picture === null) return null;
  const kept = await store.pictureShape(move.picture.uuid);
  if (kept !== null || copy === null) return kept;
  try {
    return await store.keepPicture(move.picture.uuid, await copy.picture(move.picture.address), deps.now());
  } catch (error) {
    if (!(error instanceof WgerError)) throw error;
    deps.log.warn('library.picture_failed', { count: move.id, kind: error.kind, ...(error.status === null ? {} : { status: error.status }) });
    return null;
  }
}

/** A move as the app shows it: no picture and no words without their credit. Null when its words
 * have none (a licence this server no longer uses). */
export async function libraryMoveView(deps: Deps, move: KeptLibraryMove) {
  const words = credited(move.words);
  if (words === null) return null;
  const shape = await pictureFor(deps, move);
  const picture = shape === null || move.picture === null ? null : credited(move.picture);
  return {
    id: move.id,
    name: move.name,
    muscles: move.muscles,
    also: move.also,
    kit: move.kit,
    picture: picture === null || shape === null ? null : shape,
    steps: move.steps,
    credit: { picture: picture?.credit ?? null, words: words.credit, source: move.source },
  };
}

export function getLibraryMove(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const id = MoveId.safeParse(req.params.id);
    const kept = id.success ? await deps.library.store.one(id.data) : null;
    const move = kept === null ? null : await libraryMoveView(deps, kept);
    if (move === null) throw notFound();
    res.status(200).json({ move });
  };
}
