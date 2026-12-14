// The pint button's calls (docs/api.md, The pint button): a press, answered with Auto's stream (the
// press is kept whatever follows; only 400 and 404 no_group refuse it before the stream), and the
// next morning's follow-up acknowledged. The press carries `{ tell }` and nothing else.

import type { ApiClient } from '../api/client';
import type { StreamingResponse } from '../api/transport-types';
import { pintRoutes } from './routes';

export type Tell = 'auto' | 'group';

export function pressPint(client: ApiClient, tell: Tell): Promise<StreamingResponse> {
  return client.stream(pintRoutes.press, { body: { tell } });
}

export function acknowledgeFollowUp(client: ApiClient): Promise<void> {
  return client.request(pintRoutes.followUp);
}
