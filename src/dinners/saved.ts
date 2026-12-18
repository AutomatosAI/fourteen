// A dinner's recipe already in the person's book: the id of the item with the very same content, so
// the dinner's page opens it there instead of saving it twice. Both sides were read through the one
// recipe schema (src/book/content.ts), so the same recipe is the same JSON. Pure.

import type { Recipe } from '../book/content';
import type { Book } from '../book/schemas';

export function savedAs(recipe: Recipe, book: Book | undefined): string | null {
  const wanted = JSON.stringify(recipe);
  return book?.mine.find((item) => JSON.stringify(item.content) === wanted)?.id ?? null;
}
