// A photo on the person's check-in (US-209, PUT and DELETE /v1/check-ins/{date}/photo): uploaded
// once (draft.ts), then put on the check-in of that day. Which photo today's check-in carries is
// the server's word (GET /v1/today `checkInPhoto`), read again after either. Pure over the client.

import type { ApiClient } from '../api/client';
import { putCheckInPhoto, uploadPhoto } from './api';
import { photoOf, uploadedDraft, type PhotoDraft } from './draft';
import type { PhotoRef } from './schemas';

/** The draft uploaded (once) and put on the check-in of `date`. */
export async function attachToCheckIn(
  client: ApiClient,
  date: string,
  draft: PhotoDraft,
): Promise<PhotoRef> {
  const uploaded = await uploadedDraft(draft, (photo, key) => uploadPhoto(client, photo, key));
  return putCheckInPhoto(client, date, photoOf(uploaded));
}
