// A photo going to a coach (PRD-002 US-209; PRD-001 C5): the one place a picture leaves the server,
// behind the one setting COACH_PHOTOS (off unless set). Off, nothing here sends anything: the app is
// told (GET /v1/me capabilities.chefPhotos) and shows no button, and a request that names a photo
// for a coach anyway is 400.
//
// On, the picture goes as core takes it (automatos/calls.ts Picture): the stored JPEG in base64,
// with that one turn or that one room post, and core keeps no bytes. The stored JPEG is sent as it
// is: the phone makes it at most 1,600 pixels on its long side and the server's limit is 2 MiB,
// which core's 2 MB limit holds; the server has no image library to make it smaller and adds none.
// Core's refusal of the picture (413 over its size, 422 unreadable, or a coach whose model cannot
// read pictures; nothing saved) is the one plain sentence picture_refused.
//
// Never a number from a picture: the coaches' instructions and the app say no calories, no
// portion sizes, no body talk, whatever a picture shows.

import { refusedWith, type Picture } from '../automatos/index.js';
import type { AppDeps } from '../deps.js';
import type { Failure } from '../http/failure.js';
import { invalidRequest } from '../http/failure.js';
import { pictureRefused, photoNotFound } from './failures.js';
import type { Photo } from './rows.js';

const JPEG: Picture['mediaType'] = 'image/jpeg';

/** True when a coach may be sent pictures here (COACH_PHOTOS). */
export const coachPhotosOn = (deps: Pick<AppDeps, 'photos'>): boolean => deps.photos.coachPhotos;

/** The photo as a coach is sent it; 400 while COACH_PHOTOS is off, 404 when its bytes are gone. */
export async function pictureFor(deps: Pick<AppDeps, 'photos'>, photo: Photo): Promise<Picture> {
  if (!coachPhotosOn(deps)) throw invalidRequest();
  const bytes = await deps.photos.store.blobs.read(photo.id);
  if (bytes === null) throw photoNotFound();
  return { mediaType: JPEG, data: bytes.toString('base64') };
}

/** Core's refusal of a call that carried a picture, as the app's answer; null for any other failure. */
export function pictureFailureOf(error: unknown): Failure | null {
  return refusedWith(error, 413) || refusedWith(error, 422) ? pictureRefused() : null;
}
