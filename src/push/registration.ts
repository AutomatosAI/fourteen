// The phone's push registration (US-116), pure over its ports so it is tested without a phone. With
// the person's permission and the app's EAS project id, the phone's Expo push token is sent to the
// server (PUT /v1/me/push-token), once for each token and session's client, and again when the
// token changes. With no project id (the project is not linked yet), or no permission, nothing is
// asked of the phone and nothing is sent; nothing is said to the person either way. On the one
// leave path (src/session/leave.ts) the token is taken back (DELETE /v1/me/push-token) before the
// phone is cleared: best effort, bounded in time, a failure logged by its class only, and never a
// reason to stop leaving. After a delete-all the server has already dropped every token, so the
// registration is only forgotten (forget).

import type { ApiClient } from '../api/client';
import { logger } from '../lib/logger';
import type { Permission } from '../reminders/schedule';
import { registerPushToken, unregisterPushToken } from './api';
import { isExpoPushToken, type PushPlatform } from './schemas';

/** How long leaving waits for the token's DELETE before it goes on without it. */
export const UNREGISTER_TIMEOUT_MS = 5_000;

export type PushPorts = Readonly<{
  /** The EAS project id from the app's config (project-id.ts); null when there is none. */
  projectId: () => string | null;
  /** The phone's notification permission, as it stands. */
  permission: () => Promise<Permission>;
  /** The phone's Expo push token for that project; never shows a prompt. */
  expoToken: (projectId: string) => Promise<string>;
  platform: PushPlatform;
}>;

export type PushRegistration = Readonly<{
  /** Sends the phone's token when there is one to send and it was not sent for this client. */
  register: (client: ApiClient) => Promise<void>;
  /** Leaving: the token taken back on the server, best effort, then forgotten. */
  unregister: () => Promise<void>;
  /** Forgets the token without a call (the server dropped it: delete-all). */
  forget: () => void;
}>;

type Sent = Readonly<{ client: ApiClient; token: string }>;

const classOf = (error: unknown) => (error instanceof Error ? error.name : typeof error);

/** The token to send now, or null: no project, no permission, or the phone has none. */
async function tokenToSend(ports: PushPorts): Promise<string | null> {
  const projectId = ports.projectId();
  if (projectId === null) return null;
  if ((await ports.permission()) !== 'granted') return null;
  try {
    const token = await ports.expoToken(projectId);
    return isExpoPushToken(token) ? token : null;
  } catch (error) {
    logger.warn('[push] the phone gave no push token', classOf(error));
    return null;
  }
}

async function bounded(call: (signal: AbortSignal) => Promise<void>, ms: number): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    await call(controller.signal);
  } finally {
    clearTimeout(timer);
  }
}

export function createPushRegistration(
  ports: PushPorts,
  timeoutMs = UNREGISTER_TIMEOUT_MS,
): PushRegistration {
  let sent: Sent | null = null;
  const register = async (client: ApiClient) => {
    const token = await tokenToSend(ports);
    if (token === null) return;
    if (sent !== null && sent.client === client && sent.token === token) return;
    try {
      await registerPushToken(client, token, ports.platform);
      sent = Object.freeze({ client, token });
    } catch (error) {
      logger.warn('[push] could not register the push token', classOf(error));
    }
  };
  const unregister = async () => {
    const leaving = sent;
    sent = null;
    if (leaving === null) return;
    try {
      await bounded(
        (signal) => unregisterPushToken(leaving.client, leaving.token, signal),
        timeoutMs,
      );
    } catch (error) {
      logger.warn('[push] could not take the push token back', classOf(error));
    }
  };
  const forget = () => {
    sent = null;
  };
  return Object.freeze({ register, unregister, forget });
}
