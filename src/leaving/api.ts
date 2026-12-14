// The leave and remove calls (docs/api.md, Leaving a group) through the one client. Both answer
// 204 with no body. Plain functions over an ApiClient, so the tests run them over a fake server.

import type { ApiClient } from '../api/client';
import { leavingRoutes } from './routes';

export function leaveGroup(client: ApiClient): Promise<void> {
  return client.request(leavingRoutes.leave);
}

export function removeMember(client: ApiClient, memberId: string): Promise<void> {
  return client.request(leavingRoutes.remove, { params: { memberId } });
}
