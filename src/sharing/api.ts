// The sharing calls (docs/api.md, What the group sees) through the one client, each answer parsed
// by zod. Plain functions over an ApiClient, so the tests run them over a fake server; the screens
// call them through TanStack Query (use-sharing.ts).

import type { ApiClient } from '../api/client';
import { sharingRoutes } from './routes';
import { SharingSchema, sharingBody, tellOnStartBody, type Sharing } from './schemas';

export function readSharing(client: ApiClient): Promise<Sharing> {
  return client.request(sharingRoutes.sharing, { schema: SharingSchema });
}

/** Turns "Tell the group when I start a workout" on or off; 403 more_consent_required without its wording. */
export function saveTellOnStart(
  client: ApiClient,
  sharing: Sharing,
  on: boolean,
): Promise<Sharing> {
  const body = tellOnStartBody(sharing, on);
  return client.request(sharingRoutes.save, { body, schema: SharingSchema });
}

/** Sends the switches (sharingBody: never what the person shares of their weight). */
export function saveSharing(client: ApiClient, sharing: Sharing): Promise<Sharing> {
  return client.request(sharingRoutes.save, { body: sharingBody(sharing), schema: SharingSchema });
}
