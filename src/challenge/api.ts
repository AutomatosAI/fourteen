// The challenge's one call (docs/api.md POST /v1/groups/current/challenge/swap): no body, and Today
// as the answer, parsed with Today's schema. 403 owner_only, 409 challenge_settled.

import type { ApiClient } from '../api/client';
import { TodaySchema, type Today } from '../today/schemas';
import { challengeRoutes } from './routes';

export function swapChallenge(client: ApiClient): Promise<Today> {
  return client.request(challengeRoutes.swap, { schema: TodaySchema });
}
