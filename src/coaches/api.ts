// A private turn (docs/api.md, POST /v1/coaches/{coach}/turns): the body is exactly `{ text }`, and
// `photoId` for a picture to Chef while the server lets Chef read one (US-209), and `week` while the
// person lets coaches see their week (US-305: src/coach-week), nothing else from the phone
// (src/api/__tests__/request-bodies.test.ts holds it). With neither, the body is `{ text }`. A refusal before
// the stream is an ApiError from the client (409 turn_in_progress, 429 limit_reached, 502
// automatos_unavailable, 503 automatos_busy); once the stream has started, its status stays 200
// and a failure is an `e:` frame (stream.ts). Callers screen the text first (checkBeforeSend).

import type { ApiClient } from '../api/client';
import type { StreamingResponse } from '../api/transport-types';
import type { CoachWeek } from '../coach-week/week';
import type { Coach } from './coaches';
import { coachRoutes } from './routes';

export function sendTurn(
  client: ApiClient,
  coach: Coach,
  text: string,
  signal?: AbortSignal,
  photoId?: string,
  week?: CoachWeek,
): Promise<StreamingResponse> {
  const withPhoto = photoId === undefined ? { text } : { text, photoId };
  const body = week === undefined ? withPhoto : { ...withPhoto, week };
  return client.stream(coachRoutes.turn, { params: { coach }, body, signal });
}
