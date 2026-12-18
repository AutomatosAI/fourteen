// A person's own photo on its way to Chef, with a private turn (routes/coaches.ts) or with a recipe
// draft (routes/drafts.ts; PRD-004 US-415). One set of checks and one mark for both:
//
// - Before any lease, the photo may go at all: COACH_PHOTOS is on (400), the person agreed to the
//   wording that names photos (403 photos_consent_required), and it is the person's own, not used
//   anywhere but with Chef (404 photo_not_found, whatever the reason). Chef is one place: a photo sent
//   to Chef may be sent to Chef again, so "ask again" needs no second upload.
// - Once the lease and the day's limit hold, it is marked as Chef's. A call refused before it reaches
//   Chef lets go of a mark it made, so the upload can still go elsewhere.

import { agreedSince, PHOTOS_CONSENT_VERSION } from '../consent/store.js';
import type { AppDeps } from '../deps.js';
import { invalidRequest } from '../http/failure.js';
import type { Person } from '../people/store.js';
import { coachPhotosOn } from './coach-picture.js';
import { photoNotFound, photosConsentRequired } from './failures.js';
import type { Photo } from './store.js';

const sendable = (photo: Photo | null, person: Person): photo is Photo =>
  photo !== null && photo.personId === person.id && (photo.use === null || photo.use === 'coach');

/** The photo as it is now, when it may go to Chef; else 400, 403 or 404. */
export async function photoForChef(deps: Pick<AppDeps, 'photos' | 'consents'>, person: Person, photoId: string): Promise<Photo> {
  if (!coachPhotosOn(deps)) throw invalidRequest();
  if (!agreedSince(await deps.consents.recordedVersions(person.id), PHOTOS_CONSENT_VERSION)) throw photosConsentRequired();
  const photo = await deps.photos.store.byId(photoId);
  if (!sendable(photo, person)) throw photoNotFound();
  return photo;
}

export type MarkedPhoto = Readonly<{ photo: Photo; release: () => Promise<void> }>;

/** The photo marked as Chef's, and how to let go of a mark made now; 404 when it went meanwhile. */
export async function markForChef(deps: Pick<AppDeps, 'photos'>, person: Person, before: Photo, at: Date): Promise<MarkedPhoto> {
  const photo = await deps.photos.store.attachToCoach(before.id, person.id, at);
  if (photo === null) throw photoNotFound();
  const release = async (): Promise<void> => {
    if (before.use === null) await deps.photos.store.unmarkCoach(photo.id);
  };
  return { photo, release };
}
