// What the server says about a photo (docs/api.md, Photos), read with zod: an upload's answer, and
// a photo as a chat line, a check-in or a message names it. Never its bytes: those are read on
// their own (api.ts readPhotoBytes) and held in memory only (photo-cache.ts).

import { z } from 'zod';

const ID_MOST = 200;
/** The server refuses a side over 4,096 px; the phone sends at most 1,600. */
const SIDE_MOST = 4_096;
/** The person's own words for the picture (docs/api.md: 1 to 200). */
export const ALT_MOST = 200;
/** A photo's words in the group chat (docs/api.md: 1 to 500). */
export const CAPTION_MOST = 500;

const Side = z.number().int().min(1).max(SIDE_MOST);

export const PhotoRefSchema = z.object({
  id: z.string().min(1).max(ID_MOST),
  alt: z.string().max(ALT_MOST).nullable().catch(null),
  width: Side,
  height: Side,
});
export type PhotoRef = z.infer<typeof PhotoRefSchema>;

/** A photo as the phone keeps it (a Chef thread's message): the same fields, read strictly. */
export const KeptPhotoSchema = z.object({
  id: z.string().min(1).max(ID_MOST),
  alt: z.string().max(ALT_MOST).nullable(),
  width: Side,
  height: Side,
});

/** POST /v1/photos: 201 (new) or 200 (the same key again), the same photo either way. */
export const UploadedSchema = z.object({
  photo: z.object({ id: z.string().min(1).max(ID_MOST), width: Side, height: Side }),
});
export type Uploaded = z.infer<typeof UploadedSchema>['photo'];

/** PUT /v1/check-ins/{date}/photo: the photo as the check-in now carries it. */
export const CheckInPhotoSchema = z.object({ photo: PhotoRefSchema });
