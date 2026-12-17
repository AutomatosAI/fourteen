// Pictures of the moves (PRD-004 US-414; docs/api.md, "Pictures of the moves"), signed in and behind
// the consent gate. They are no person's, so no group is named and nothing of the caller is read.
//
// POST /v1/moves/lookup          { names } → the moves Fourteen has a picture or steps for, each with
//                                its credit (a body, not a query: names may come from a draft)
// GET  /v1/moves/pictures/{id}   the picture
//
// Both answer from the copy this server keeps (moves/job.ts): nothing here calls wger.

import type { Request, Response } from 'express';
import { z } from 'zod';

import type { AppDeps } from '../deps.js';
import { bodyOf } from '../http/body.js';
import { Failure } from '../http/failure.js';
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

export type CreditView = Readonly<{ author: string; licence: string; licenceUrl: string }>;

type Shown<T> = Readonly<{ what: T; credit: CreditView }>;

/** What is kept, with its credit as the licence asks for it. One whose licence has no address here
 * has no credit, so it is not shown. */
function credited<T extends Credited>(kept: T | null): Shown<T> | null {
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

export function postMoveLookup(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const asked = [...new Set(bodyOf(LookupBody, req).names)];
    const byKey = new Map(deps.moves.list.map((row) => [moveKeyOf(row.name), row.wger]));
    const listed = asked.flatMap((one) => {
      const exercise = byKey.get(moveKeyOf(one));
      return exercise === undefined ? [] : [{ asked: one, exercise }];
    });
    const kept = await deps.moves.store.kept([...new Set(listed.map((one) => one.exercise))]);
    const moves = listed.flatMap(({ asked: one, exercise }) => {
      const found = kept.get(exercise);
      const view = found === undefined ? null : moveView(one, found);
      return view === null ? [] : [view];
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
