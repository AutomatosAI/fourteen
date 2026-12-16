// A picture going to the coaches with a post in the group's room (PRD-002 US-209), only while
// COACH_PHOTOS is on (photos/coach-picture.ts) and only when the post mentions a coach: the post's
// own photo (photoId), the person's upload, claimed for the post before it is sent so a retry never
// sends it twice; the claim is let go when nothing was saved. A photo goes with that one message
// only: a reply to it sends words, never the photo again.
//
// Without a coach mentioned, or with COACH_PHOTOS off, a photo is the server's own line
// (POST /v1/groups/current/chat/photos) and no coach sees it; a post naming a photo anyway is 400.

import type { Picture } from '../automatos/index.js';
import { agreedSince, PHOTOS_CONSENT_VERSION } from '../consent/store.js';
import type { AppDeps } from '../deps.js';
import { invalidRequest } from '../http/failure.js';
import type { PersonId } from '../people/ids.js';
import { coachPhotosOn, pictureFor } from './coach-picture.js';
import { photoNotFound, photosConsentRequired } from './failures.js';
import { refOf, type PhotoRef } from './rows.js';

type Deps = Pick<AppDeps, 'photos' | 'consents' | 'now'>;

export type RoomPictureAsk = Readonly<{
  personId: PersonId;
  groupId: string;
  memberId: string;
  photoId: string | undefined;
  alt: string | null;
  withCoach: boolean;
}>;

/** What goes with the post: the picture, the post's own photo (to settle after) and how it shows. */
export type RoomPicture = Readonly<{
  picture: Picture;
  claimed: string;
  shown: PhotoRef;
}>;

async function ownPicture(deps: Deps, ask: RoomPictureAsk, photoId: string): Promise<RoomPicture> {
  if (!agreedSince(await deps.consents.recordedVersions(ask.personId), PHOTOS_CONSENT_VERSION))
    throw photosConsentRequired();
  const at = deps.now();
  const photo = await deps.photos.store.claimForMessage({ ...ask, at, photoId, alt: ask.alt });
  if (photo === null) throw photoNotFound();
  try {
    return { picture: await pictureFor(deps, photo), claimed: photo.id, shown: refOf(photo) };
  } catch (error) {
    await deps.photos.store.settleMessage(photo.id, null);
    throw error;
  }
}

/** The post's own picture, or null when it names none. */
export async function roomPictureFor(deps: Deps, ask: RoomPictureAsk): Promise<RoomPicture | null> {
  if (ask.photoId === undefined) return null;
  if (!ask.withCoach || !coachPhotosOn(deps)) throw invalidRequest();
  return ownPicture(deps, ask, ask.photoId);
}
