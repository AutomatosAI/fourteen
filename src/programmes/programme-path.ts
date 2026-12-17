// The app path of one programme: /coaches/programmes/{id}. Its one parameter is read back by the
// book's own rule (src/book/item-path.ts itemParam). Pure.

import { routes } from '../navigation/routes';

export function programmePath(id: string): string {
  return `${routes.programme}/${encodeURIComponent(id)}`;
}
