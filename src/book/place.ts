// What the lists of Workouts and Recipes say about themselves to the frame around them: which item
// stands first, and which list an item is in. Pure.

import type { ContentKind } from './content';
import type { BookLibrary } from './library/schemas';
import type { Book } from './schemas';

/** The first item of a list as it is drawn: the person's own, then the group's, then the library's. */
export function firstItemId(
  kind: ContentKind,
  book: Book | undefined,
  library: BookLibrary | undefined,
): string | null {
  if (book === undefined) return null;
  const own = [...book.mine, ...book.group].find((item) => item.content.kind === kind);
  if (own !== undefined) return own.id;
  const rows = kind === 'workout' ? library?.workouts : library?.recipes;
  return rows?.[0]?.id ?? null;
}

/** Which list an item is in, or null while neither has it. */
export function kindOfItem(
  id: string,
  book: Book | undefined,
  library: BookLibrary | undefined,
): ContentKind | null {
  const own = [...(book?.mine ?? []), ...(book?.group ?? [])].find((item) => item.id === id);
  if (own !== undefined) return own.content.kind;
  if (library?.workouts.some((row) => row.id === id) === true) return 'workout';
  return library?.recipes.some((row) => row.id === id) === true ? 'recipe' : null;
}
