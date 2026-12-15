// A photo the person picked and has not posted yet (US-209): the redrawn photo, the words they gave
// it, and the Idempotency-Key made once when it was picked. Sending it uploads once: a retry sends
// the same key (the server answers the photo it already has), and once the server has answered
// the photo's id is kept on the draft, so a second try of the post never uploads again. Pure over
// its ports.

import { isApiError, userMessage } from '../api/errors';
import { altOf } from './labels';
import type { PreparedPhoto } from './prepare';
import type { Uploaded } from './schemas';
import { PHOTO_COPY } from './strings';

export type PhotoDraft = Readonly<{
  key: string;
  photo: PreparedPhoto;
  alt: string;
  /** The server's photo once the upload went; null until then. */
  uploaded: Uploaded | null;
}>;

export function newDraft(photo: PreparedPhoto, key: string): PhotoDraft {
  return { key, photo, alt: '', uploaded: null };
}

export function withAlt(draft: PhotoDraft, alt: string): PhotoDraft {
  return { ...draft, alt };
}

export type Upload = (photo: PreparedPhoto, key: string) => Promise<Uploaded>;

/** The draft with its server photo: uploaded now, or the one an earlier try got. */
export async function uploadedDraft(draft: PhotoDraft, upload: Upload): Promise<PhotoDraft> {
  if (draft.uploaded !== null) return draft;
  return { ...draft, uploaded: await upload(draft.photo, draft.key) };
}

/** What the post sends for the picture: its id and the person's words (null for none). */
export function photoOf(draft: PhotoDraft): Readonly<{ photoId: string; alt: string | null }> {
  if (draft.uploaded === null) throw new Error('A photo was posted before its upload.');
  return { photoId: draft.uploaded.id, alt: altOf(draft.alt) };
}

const WORDS: Readonly<Record<string, string>> = Object.freeze({
  photo_too_large: PHOTO_COPY.tooLarge,
  photo_not_supported: PHOTO_COPY.notSupported,
  picture_refused: PHOTO_COPY.chefRefused,
  photo_not_found: PHOTO_COPY.unavailable,
  limit_reached: PHOTO_COPY.limit,
});

/** What a refused photo says: the photo's own refusals in plain words, else the taxonomy's. */
export function photoRefusalWords(error: unknown, now?: number): string {
  const code = isApiError(error) ? error.code : undefined;
  const own = code === undefined ? undefined : WORDS[code];
  return own ?? userMessage(error, now);
}
