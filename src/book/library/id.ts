// An item of the recipes and workouts library by its id (docs/api.md, "The recipes and workouts
// library"): its first word is who wrote it, so it is never taken for an item in the book, whose ids
// are the server's uuids. Pure.

import { BY } from '../schemas';

const LIBRARY_ID_MOST = 64;
const SHAPE = new RegExp(`^(${BY.join('|')})(-[a-z0-9]+)+$`);

export const isLibraryId = (id: string): boolean => id.length <= LIBRARY_ID_MOST && SHAPE.test(id);
