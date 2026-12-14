// A private turn (docs/api.md, POST /v1/coaches/{coach}/turns): the body is exactly `{ text }`,
// nothing else from the phone (src/api/__tests__/request-bodies.test.ts holds it). A refusal before
// the stream is an ApiError from the client (409 turn_in_progress, 429 limit_reached, 502
// automatos_unavailable, 503 automatos_busy); once the stream has started, its status stays 200
// and a failure is an `e:` frame (stream.ts). Callers screen the text first (checkBeforeSend).

import type { ApiClient } from '../api/client';
import type { StreamingResponse } from '../api/transport-types';
import type { Coach } from './coaches';
import { coachRoutes } from './routes';

export function sendTurn(
  client: ApiClient,
  coach: Coach,
  text: string,
  signal?: AbortSignal,
): Promise<StreamingResponse> {
  return client.stream(coachRoutes.turn, { params: { coach }, body: { text }, signal });
}
