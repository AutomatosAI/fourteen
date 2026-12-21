// Pictures of the moves (PRD-004 US-414; docs/api.md, "Pictures of the moves"), signed in and behind
// the consent gate. They are no person's, so no group is named and nothing of the caller is read.
//
// POST /v1/moves/lookup          { names } → the moves Fourteen has a picture or steps for, each with
//                                its credit, and the moves library's move each name means (PRD-006
//                                US-605; a body, not a query: names may come from a draft)
// GET  /v1/moves/pictures/{id}   the picture: the checked list's, or the library's (library/)
//
// Both answer from what this server keeps (moves/job.ts, library/job.ts): nothing here calls wger.

import type { Request, Response } from 'express';
import { z } from 'zod';

import type { AppDeps } from '../deps.js';
import { bodyOf } from '../http/body.js';
import { Failure } from '../http/failure.js';
import { libraryMatchOf } from '../library/match.js';
import { OTHER_NAMES } from '../library/other-names.js';
import type { Named } from '../library/reads.js';
import { MOVE_NAME_MAX, moveKeyOf } from './list.js';
import { licenceAddressOf } from './licences.js';
import type { KeptMove, KeptPicture } from './store.js';
import type { Credited } from './wger.js';

/** As many moves as one workout holds (3 parts of 12). */
export const NAMES_MAX = 36;
const name = z.string().refine((value) => value.trim() !== '' && [...value].length <= MOVE_NAME_MAX);
const LookupBody = z.strictObject({ names: z.array(name).min(1).max(NAMES_MAX) });
const PictureId = z.uuid();

const pictureNotFound = (): Failure => new Failure(404, 'picture_not_found', "That picture isn't here.");

type Deps = Pick<AppDeps, 'moves'>;
type LookupDeps = Pick<AppDeps, 'moves' | 'library'>;

export type CreditView = Readonly<{ author: string; licence: string; licenceUrl: string }>;

type Shown<T> = Readonly<{ what: T; credit: CreditView }>;

/** What is kept, with its credit as the licence asks for it. One whose licence has no address here
 * has no credit, so it is not shown. */
export function credited<T extends Credited>(kept: T | null): Shown<T> | null {
  const licenceUrl = kept === null ? null : licenceAddressOf(kept.licence);
  if (kept === null || licenceUrl === null) return null;
  return { what: kept, credit: { author: kept.author, licence: kept.licence, licenceUrl } };
}

const pictureView = ({ what }: Shown<KeptPicture>) => ({ id: what.id, width: what.width, height: what.height });

/** A move as the app shows it: no picture and no steps without their credit. Null when neither. */
export function moveView(asked: string, kept: KeptMove) {
  const picture = credited(kept.picture);
  const steps = credited(kept.steps);
  const any = picture ?? steps;
  if (any === null) return null;
  return {
    name: asked,
    picture: picture === null ? null : pictureView(picture),
    steps: steps === null ? null : steps.what.steps,
    credit: { picture: picture?.credit ?? null, steps: steps?.credit ?? null, source: any.what.source },
  };
}

type MoveView = NonNullable<ReturnType<typeof moveView>>;

/** One name's answer: what is kept for it, and the library's move it means; nothing with neither. */
function answerOf(name: string, view: MoveView | null, library: Named | null) {
  if (view !== null) return [{ ...view, library: library?.id ?? null }];
  if (library === null) return [];
  return [{ name, picture: null, steps: null, credit: { picture: null, steps: null, source: library.source }, library: library.id }];
}

const eachOnce = (ids: readonly (number | undefined)[]): readonly number[] => [...new Set(ids.filter((id) => id !== undefined))];

export function postMoveLookup(deps: LookupDeps) {
  return async (req: Request, res: Response): Promise<void> => {
    const asked = [...new Set(bodyOf(LookupBody, req).names)];
    const byKey = new Map(deps.moves.list.map((row) => [moveKeyOf(row.name), row.wger]));
    const listed = asked.map((one) => {
      const exercise = byKey.get(moveKeyOf(one));
      return { asked: one, exercise, means: exercise ?? OTHER_NAMES.get(moveKeyOf(one)) };
    });
    const kept = await deps.moves.store.kept(eachOnce(listed.map(({ exercise }) => exercise)));
    const found = await deps.library.store.named([...new Set(asked.map(moveKeyOf))], eachOnce(listed.map(({ means }) => means)));
    const moves = listed.flatMap(({ asked: one, exercise, means }) => {
      const keptOne = exercise === undefined ? undefined : kept.get(exercise);
      const view = keptOne === undefined ? null : moveView(one, keptOne);
      return answerOf(one, view, libraryMatchOf(one, means, found));
    });
    res.status(200).json({ moves });
  };
}

export function getMovePicture(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const id = PictureId.safeParse(req.params.id);
    const picture = id.success ? await deps.moves.store.pictureBytes(id.data) : null;
    if (picture === null) throw pictureNotFound();
    res.setHeader('Content-Type', picture.type);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'");
    res.setHeader('Content-Disposition', 'inline');
    res.status(200).end(picture.bytes);
  };
}
