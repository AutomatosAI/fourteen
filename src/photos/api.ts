// The photo calls (docs/api.md, Photos), through the one client. The upload sends a PreparedPhoto's
// bytes as they are (Content-Type image/jpeg) and nothing else: no name, no place, no date, no
// field of any kind beside the bytes; the Idempotency-Key is made once for a picked photo and sent
// again on every retry, so a retry never stores it twice. A photo is read back with the bearer, as
// bytes under a cap, and only a JPEG by its first bytes is drawn.

import type { ApiClient } from '../api/client';
import { ApiError } from '../api/errors';
import { looksLikeJpeg } from './base64';
import type { PreparedPhoto } from './prepare';
import { photoRoutes } from './routes';
import { CheckInPhotoSchema, UploadedSchema, type PhotoRef, type Uploaded } from './schemas';

export const JPEG_TYPE = 'image/jpeg';
/** The server refuses more than 2 MiB; a photo read back is never larger. */
export const PHOTO_MOST_BYTES = 2 * 1024 * 1024;

export function uploadPhoto(
  client: ApiClient,
  photo: PreparedPhoto,
  key: string,
  signal?: AbortSignal,
): Promise<Uploaded> {
  return client
    .request(photoRoutes.upload, {
      body: { kind: 'bytes', bytes: photo.bytes, contentType: JPEG_TYPE },
      idempotencyKey: key,
      schema: UploadedSchema,
      signal,
    })
    .then((answer) => answer.photo);
}

/** A photo's bytes, read with the bearer; anything but a JPEG is an invalid_response. */
export async function readPhotoBytes(client: ApiClient, id: string): Promise<Uint8Array> {
  const body = await client.binary(photoRoutes.read, {
    params: { id },
    maxBytes: PHOTO_MOST_BYTES,
  });
  if (!looksLikeJpeg(body.bytes)) throw new ApiError('invalid_response');
  return body.bytes;
}

export function removePhoto(client: ApiClient, id: string): Promise<void> {
  return client.request(photoRoutes.remove, { params: { id } });
}

/** The photo on the person's check-in of `date`; it replaces one already there. */
export function putCheckInPhoto(
  client: ApiClient,
  date: string,
  photo: Readonly<{ photoId: string; alt: string | null }>,
): Promise<PhotoRef> {
  return client
    .request(photoRoutes.checkIn, {
      params: { date },
      body: { photoId: photo.photoId, alt: photo.alt },
      schema: CheckInPhotoSchema,
    })
    .then((answer) => answer.photo);
}

export function removeCheckInPhoto(client: ApiClient, date: string): Promise<void> {
  return client.request(photoRoutes.checkInRemove, { params: { date } });
}
