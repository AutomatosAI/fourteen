// The app path of one workout or recipe: /coaches/book/{id}, an id from the book or from the library
// (library/id.ts tells them apart); and the route's one parameter read back. Pure.

import { routes } from '../navigation/routes';

export function itemPath(id: string): string {
  return `${routes.bookItem}/${encodeURIComponent(id)}`;
}

/** The item route's parameter: its id, or null for anything else. */
export function itemParam(params: Readonly<Record<string, string | string[] | undefined>>) {
  const id = params['id'];
  return typeof id === 'string' && id.length > 0 && id.length <= 200 ? id : null;
}

/** The id an item's path names (itemPath's inverse), or null for any other path. */
export function itemIdOf(path: string): string | null {
  if (!path.startsWith(`${routes.bookItem}/`)) return null;
  const tail = path.slice(routes.bookItem.length + 1);
  return tail === '' || tail.includes('/') ? null : decodeURIComponent(tail);
}
