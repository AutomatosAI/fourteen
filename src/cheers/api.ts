// The cheer calls (docs/api.md PUT and DELETE /v1/groups/current/chat/events/{id}/cheer), through
// the one client. No body. 204 both; 404 not_found for a line the person cannot see or that takes
// no cheers, 400 invalid_request for their own.

import type { ApiClient } from '../api/client';
import { cheerRoutes } from './routes';

export function setCheer(client: ApiClient, eventId: string, on: boolean): Promise<void> {
  return client.request(on ? cheerRoutes.cheer : cheerRoutes.takeBack, { params: { id: eventId } });
}
