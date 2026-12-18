// The counting switch's one call (docs/api.md PUT /v1/me/counting) through the one client: a yes or
// a no, answered 204. Whether the person is counted is read with the person (GET /v1/me
// `counting`, src/onboarding/me.ts). A plain function over an ApiClient, so the tests run it over a
// fake server.

import type { ApiClient } from '../api/client';
import { countingRoutes } from './routes';

export function saveCounting(client: ApiClient, on: boolean): Promise<void> {
  return client.request(countingRoutes.save, { body: { on } });
}
