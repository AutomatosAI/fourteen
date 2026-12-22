// The recipes and workouts library (PRD-007; docs/api.md, "The recipes and workouts library"), signed
// in and behind the consent gate. Its items are no person's, so no group is named and nothing of the
// caller is read or kept.
//
// GET /v1/book/library        { recipes, workouts }: every item as a row, in the order it is listed
// GET /v1/book/library/{id}   { item }: one of them whole, as a book item's content; 404 item_not_found
//
// Saving one is POST /v1/book with its content and who wrote it (routes/book.ts); reporting one is
// POST /v1/reports (routes/reports.ts).

import type { Request, Response } from 'express';

import { libraryId } from '../book/library-store.js';
import { foodIdsOf, libraryItemViewOf, libraryViewOf } from '../book/library-view.js';
import { pictureFinder, type PictureDeps } from '../book/pictures-of.js';
import type { FoodValues } from '../catalogue/client.js';
import type { AppDeps } from '../deps.js';
import { libraryItemNotFound } from '../http/failure.js';

type Deps = PictureDeps & Pick<AppDeps, 'catalogue'>;

/** A food's values count however long ago they were read: a job reads them again
 * (catalogue/library-foods.ts). */
const ANY_TIME = new Date(0);
const NO_VALUES: ReadonlyMap<number, FoodValues> = new Map();

export function getBookLibrary(deps: Deps) {
  return async (_req: Request, res: Response): Promise<void> => {
    const items = await deps.chat.bookLibrary.all();
    const values = deps.catalogue.client === null ? NO_VALUES : await deps.catalogue.store.kept(foodIdsOf(items), ANY_TIME);
    const pictures = await pictureFinder(deps, items.map((item) => item.content), items);
    res.status(200).json(libraryViewOf(items, values, pictures));
  };
}

export function getBookLibraryItem(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const id = libraryId.safeParse(req.params.id);
    const item = id.success ? await deps.chat.bookLibrary.one(id.data) : null;
    if (item === null) throw libraryItemNotFound();
    const pictures = await pictureFinder(deps, [item.content], [item]);
    res.status(200).json({ item: libraryItemViewOf(item, pictures) });
  };
}
