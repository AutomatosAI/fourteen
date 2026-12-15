// The app path of one workout or recipe: /coaches/book/{id}, an id from the book or one that comes
// with the app; and the route's one parameter read back. Pure.

import { routes } from '../navigation/routes';

export function itemPath(id: string): string {
  return `${routes.bookItem}/${encodeURIComponent(id)}`;
}

/** The item route's parameter: its id, or null for anything else. */
export function itemParam(params: Readonly<Record<string, string | string[] | undefined>>) {
  const id = params['id'];
  return typeof id === 'string' && id.length > 0 && id.length <= 200 ? id : null;
}
