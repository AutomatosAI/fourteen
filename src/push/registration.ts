// The phone's push registration (US-116), pure over its ports so it is tested without a phone. With
// the person's permission and the app's EAS project id, the phone's Expo push token is sent to the
// server (PUT /v1/me/push-token), once for each token and session's client, and again when the
// token changes. With no project id in the config, or no permission, nothing is
// asked of the phone and nothing is sent; nothing is said to the person either way. On the one
// leave path (src/session/leave.ts) the token is taken back (DELETE /v1/me/push-token) before the
// phone is cleared: best effort, bounded in time, a failure logged by its class only, and never a
// reason to stop leaving. When the server could not be told (offline, a session already refused,
// or nothing was registered this launch while an earlier launch's token may still stand), the
// phone gives up its own token instead (dropDeviceToken), so nothing sent to the old one arrives
// on a phone nobody is signed in on; the next sign-in registers afresh. After a delete-all the
// server has already dropped every token, so the registration is only forgotten (forget). A
// registration still on its way when the person leaves is not kept: one that had not been sent is
// not sent, and one that lands after the leaving is taken back the same way (the server, else the
// phone), so the token never stays bound to an account that left this phone. From the moment a
// session starts to leave its client registers nothing more (the app coming back to the front, or
// the token changing, while the rest of the leaving runs); when the provider could not sign the
// person out they are still signed in, and the leave path opens it again (stayed).
//
// On an iPhone every ask for the device token also fires the "token changed" event, with the token
// just given. So a registration the event started uses the event's own token and never asks the
// phone for one: asking would fire the event again, without end. Two registrations at the same
// moment for the same client and token (the app opening, and the event its own ask fired) send one
// PUT.

import type { ApiClient } from '../api/client';
import { logger } from '../lib/logger';
import type { Permission } from '../reminders/schedule';
import { registerPushToken, unregisterPushToken } from './api';
import { isExpoPushToken, type PushPlatform } from './schemas';

/** How long leaving waits for the token's DELETE before it goes on without it. */
export const UNREGISTER_TIMEOUT_MS = 5_000;

/** The phone's own push token (Apple's or Google's), as its "token changed" event gives it. */
export type DeviceToken = Readonly<{ type: PushPlatform; data: string }>;

export type PushPorts = Readonly<{
  /** The EAS project id from the app's config (project-id.ts); null when there is none. */
  projectId: () => string | null;
  /** The phone's notification permission, as it stands. */
  permission: () => Promise<Permission>;
  /**
   * The phone's Expo push token for that project; never shows a prompt. Given the phone's own token
   * it is made from that one, and the phone is not asked.
   */
  expoToken: (projectId: string, deviceToken?: DeviceToken) => Promise<string>;
  /** The phone gives up its push token: nothing sent to it arrives until it registers again. */
  dropDeviceToken: () => Promise<void>;
  platform: PushPlatform;
}>;

export type PushRegistration = Readonly<{
  /**
   * Sends the phone's token when there is one to send and it was not sent for this client. The
   * "token changed" event hands on the token it carries.
   */
  register: (client: ApiClient, deviceToken?: DeviceToken) => Promise<void>;
  /** Leaving: the token taken back on the server, or given up by the phone, then forgotten. */
  unregister: () => Promise<void>;
  /** Forgets the token without a call (the server dropped it: delete-all). */
  forget: () => void;
  /** The leaving stopped and the person is still signed in: their client may register again. */
  stayed: () => void;
}>;

type Sent = Readonly<{ client: ApiClient; token: string }>;

const classOf = (error: unknown) => (error instanceof Error ? error.name : typeof error);

/** The token to send now, or null: no project, no permission, or the phone has none. */
async function tokenToSend(ports: PushPorts, deviceToken?: DeviceToken): Promise<string | null> {
  const projectId = ports.projectId();
  if (projectId === null) return null;
  if ((await ports.permission()) !== 'granted') return null;
  try {
    const token = await ports.expoToken(projectId, deviceToken);
    return isExpoPushToken(token) ? token : null;
  } catch (error) {
    logger.warn('[push] the phone gave no push token', classOf(error));
    return null;
  }
}

const isFor = (held: Sent | null, client: ApiClient, token: string) =>
  held !== null && held.client === client && held.token === token;

/** The server has the token; false when it refused it or could not be reached. */
async function serverTook({ client, token }: Sent, platform: PushPlatform): Promise<boolean> {
  try {
    await registerPushToken(client, token, platform);
    return true;
  } catch (error) {
    logger.warn('[push] could not register the push token', classOf(error));
    return false;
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

/** The server takes the token back; false when it could not be told in time. */
async function takenBack(leaving: Sent, timeoutMs: number): Promise<boolean> {
  try {
    await bounded(
      (signal) => unregisterPushToken(leaving.client, leaving.token, signal),
      timeoutMs,
    );
    return true;
  } catch (error) {
    logger.warn('[push] could not take the push token back', classOf(error));
    return false;
  }
}

/** The phone gives up its token, within the same time; a failure is logged and nothing more. */
async function dropOnPhone(ports: PushPorts, timeoutMs: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const gaveUp = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, timeoutMs);
  });
  try {
    await Promise.race([ports.dropDeviceToken(), gaveUp]);
  } catch (error) {
    logger.warn('[push] the phone could not give up its push token', classOf(error));
  } finally {
    clearTimeout(timer);
  }
}

export function createPushRegistration(
  ports: PushPorts,
  timeoutMs = UNREGISTER_TIMEOUT_MS,
): PushRegistration {
  let sent: Sent | null = null;
  /** The one on its way to the server now: the same one is not sent beside it. */
  let sending: Sent | null = null;
  /** Counts the leavings: a registration that began before one belongs to the session that left. */
  let leavings = 0;
  /** The session's client that last asked, and the one whose session is leaving. */
  let asking: ApiClient | null = null;
  let leftBy: ApiClient | null = null;
  const beginLeaving = () => {
    sent = null;
    sending = null;
    leavings += 1;
    leftBy = asking;
  };
  /** This client's token is on the server, or on its way there. */
  const underway = (client: ApiClient, token: string) =>
    isFor(sent, client, token) || isFor(sending, client, token);
  /** A registration that landed after its person left: undone, and sent afresh next time. */
  const undo = async (late: Sent) => {
    // the person stayed, and their client has sent the same one again since: it is theirs to keep
    if (underway(late.client, late.token)) return;
    if (sent !== null && sent.token === late.token) sent = null;
    if (!(await takenBack(late, timeoutMs))) await dropOnPhone(ports, timeoutMs);
  };
  const register = async (client: ApiClient, deviceToken?: DeviceToken) => {
    if (client === leftBy) return;
    asking = client;
    const began = leavings;
    const token = await tokenToSend(ports, deviceToken);
    if (token === null || began !== leavings) return;
    if (underway(client, token)) return;
    const landed: Sent = Object.freeze({ client, token });
    sending = landed;
    const took = await serverTook(landed, ports.platform);
    if (sending === landed) sending = null;
    if (!took) return;
    if (began !== leavings) return undo(landed);
    sent = landed;
  };
  const unregister = async () => {
    const leaving = sent;
    beginLeaving();
    if (leaving !== null && (await takenBack(leaving, timeoutMs))) return;
    await dropOnPhone(ports, timeoutMs);
  };
  const stayed = () => {
    leftBy = null;
  };
  return Object.freeze({ register, unregister, forget: beginLeaving, stayed });
}
