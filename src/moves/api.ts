// The two calls for the pictures of the moves (docs/api.md), through the one client. The body holds
// the names of a workout's moves and nothing else. A picture is read as bytes under a cap, and only
// a JPEG or a PNG by its first bytes is drawn.

import type { ApiClient } from '../api/client';
import { ApiError } from '../api/errors';
import { dataUri, looksLikeJpeg, looksLikePng } from '../photos/base64';
import { moveRoutes } from './routes';
import { LookupSchema, type MoveHelp } from './schemas';

/** The server keeps no picture over 1 MiB. */
export const PICTURE_MOST_BYTES = 1024 * 1024;

export function lookUpMoves(
  client: ApiClient,
  names: readonly string[],
): Promise<readonly MoveHelp[]> {
  return client
    .request(moveRoutes.lookup, { body: { names }, schema: LookupSchema })
    .then((answer) => answer.moves);
}

/** The data address of a picture's bytes; anything but a JPEG or a PNG is an invalid_response. */
export function pictureUri(bytes: Uint8Array): string {
  if (looksLikeJpeg(bytes)) return dataUri(bytes, 'image/jpeg');
  if (looksLikePng(bytes)) return dataUri(bytes, 'image/png');
  throw new ApiError('invalid_response');
}

export async function readPicture(client: ApiClient, id: string): Promise<Uint8Array> {
  const body = await client.binary(moveRoutes.picture, {
    params: { id },
    maxBytes: PICTURE_MOST_BYTES,
  });
  return body.bytes;
}
