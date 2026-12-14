// The push calls (docs/api.md, Push), each through the one client with its answer parsed by zod.
// Plain functions over an ApiClient, so the tests run them over a fake server.

import type { ApiClient } from '../api/client';
import { pushRoutes } from './routes';
import { NotificationsSchema, type Notifications, type PushPlatform } from './schemas';

export function registerPushToken(
  client: ApiClient,
  token: string,
  platform: PushPlatform,
): Promise<void> {
  return client.request(pushRoutes.register, { body: { token, platform } });
}

/** `signal` bounds it: on the way out nothing waits long for a call that may never answer. */
export function unregisterPushToken(
  client: ApiClient,
  token: string,
  signal?: AbortSignal,
): Promise<void> {
  return client.request(pushRoutes.unregister, { body: { token }, signal });
}

export function readNotifications(client: ApiClient): Promise<Notifications> {
  return client.request(pushRoutes.notifications, { schema: NotificationsSchema });
}

/** All three are sent, as the route takes them; the answer is what the server kept. */
export function saveNotifications(
  client: ApiClient,
  settings: Notifications,
): Promise<Notifications> {
  return client.request(pushRoutes.saveNotifications, {
    body: settings,
    schema: NotificationsSchema,
  });
}
