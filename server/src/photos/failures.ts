// The photo routes' own refusals (docs/api.md, "Photos"), in the one envelope (http/failure.ts).
// Each message is plain and may be shown as sent; none repeats what the request carried.

import { Failure } from '../http/failure.js';

export const PHOTO_MESSAGES = {
  consent: 'Agree to how Fourteen keeps photos before you add one.',
  tooLarge: 'That photo is too big. Try another.',
  notSupported: "That photo can't be read. Try another.",
  notFound: "That photo isn't here.",
  noCheckIn: 'Check in for that day first.',
  pictureRefused: "Chef couldn't use that picture. Try another, or ask in words.",
  uploadLimit: "That's a lot of photos for one day. Try again tomorrow.",
} as const;

/** The person has not agreed to the wording that names photos (PHOTOS_CONSENT_VERSION). */
export const photosConsentRequired = (): Failure =>
  new Failure(403, 'photos_consent_required', PHOTO_MESSAGES.consent);
/** Over the size limit (2 MiB) while it was read, or a side over 4,096 pixels. */
export const photoTooLarge = (): Failure =>
  new Failure(413, 'photo_too_large', PHOTO_MESSAGES.tooLarge);
/** Not a JPEG by its own first bytes, or one that cannot be read. */
export const photoNotSupported = (): Failure =>
  new Failure(415, 'photo_not_supported', PHOTO_MESSAGES.notSupported);
/** No photo the caller may see or use by that id: one answer for every reason. */
export const photoNotFound = (): Failure =>
  new Failure(404, 'photo_not_found', PHOTO_MESSAGES.notFound);
export const checkInNotFound = (): Failure =>
  new Failure(404, 'check_in_not_found', PHOTO_MESSAGES.noCheckIn);
/** Automatos would not take the picture (413 or 422): nothing was sent to the coach. */
export const pictureRefused = (): Failure =>
  new Failure(422, 'picture_refused', PHOTO_MESSAGES.pictureRefused);
/** The person's uploads in 24 hours are used up; `seconds` until one is free. */
export const uploadLimitReached = (seconds: number): Failure =>
  new Failure(429, 'limit_reached', PHOTO_MESSAGES.uploadLimit, seconds);
