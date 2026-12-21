// The library's two calls (docs/api.md, "The recipes and workouts library"), through the one client,
// each answer parsed by zod (schemas.ts). Neither sends anything of the person's.

import type { ApiClient } from '../../api/client';
import { bookLibraryRoutes } from './routes';
import {
  BookLibrarySchema,
  LibraryItemAnswerSchema,
  type BookLibrary,
  type LibraryItem,
} from './schemas';

export function readBookLibrary(client: ApiClient): Promise<BookLibrary> {
  return client.request(bookLibraryRoutes.list, { schema: BookLibrarySchema });
}

export function readLibraryItem(client: ApiClient, id: string): Promise<LibraryItem> {
  return client.request(bookLibraryRoutes.item, {
    params: { id },
    schema: LibraryItemAnswerSchema,
  });
}
