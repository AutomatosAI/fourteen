// The library's calls (docs/api.md, "The recipes and workouts library"), through the one client:
// each answer parsed by zod (schemas.ts), and a recipe's picture read as bytes under a cap, only a
// JPEG by its first bytes. None sends anything of the person's.

import type { ApiClient } from '../../api/client';
import { ApiError } from '../../api/errors';
import { jpegDataUri, looksLikeJpeg } from '../../photos/base64';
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

/** The server keeps no large one over 150 KB (docs/api.md), and a small one is far under it. */
export const RECIPE_PICTURE_MOST_BYTES = 150 * 1024;

export async function readRecipePicture(client: ApiClient, id: string): Promise<Uint8Array> {
  const body = await client.binary(bookLibraryRoutes.picture, {
    params: { id },
    maxBytes: RECIPE_PICTURE_MOST_BYTES,
  });
  return body.bytes;
}

/** The data address of a recipe's picture; anything but a JPEG is an invalid_response. */
export function recipePictureUri(bytes: Uint8Array): string {
  if (!looksLikeJpeg(bytes)) throw new ApiError('invalid_response');
  return jpegDataUri(bytes);
}
