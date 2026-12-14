// The delete-all call (docs/api.md DELETE /v1/me) through the one client: 204 with no body. Open
// before consent and with no group; a failure part way is carried on by the same call again.

import type { ApiClient } from '../api/client';
import { eraseRoutes } from './routes';

export function deleteAll(client: ApiClient): Promise<void> {
  return client.request(eraseRoutes.deleteAll);
}
