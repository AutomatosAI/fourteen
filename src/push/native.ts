// Push on the phone, through expo-notifications: the app's EAS project id from its config (never a
// literal, project-id.ts), the Expo push token for it, the phone telling the app its token changed,
// a push that arrives while the app is open, and a tap on a push. The permission is the daily question's (src/reminders/native.ts): one ask
// for the whole app. A push that arrives while the app is open shows as the reminders' handler says
// (showWhileOpen), with the server's words as they came. No test imports this file: registration.ts
// and tap.ts hold the rules.

import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { makeAndroidChannels, permission } from '../reminders/native';
import { projectIdOf } from './project-id';
import { createPushRegistration, type DeviceToken } from './registration';

const platform = Platform.OS === 'android' ? 'android' : 'ios';

/** The app's one registration: use-push.ts registers through it, the leave path takes it back. */
export const appPushRegistration = createPushRegistration({
  projectId: () => projectIdOf(Constants.expoConfig),
  permission,
  // the group's channel first: Android drops a push that names a channel the phone has not made
  expoToken: async (projectId, devicePushToken) => {
    await makeAndroidChannels();
    return (await Notifications.getExpoPushTokenAsync({ projectId, devicePushToken })).data;
  },
  dropDeviceToken: () => Notifications.unregisterForNotificationsAsync(),
  platform,
});

/**
 * The phone says its push token changed, and the listener is given the new one. An iPhone says so
 * after every ask for the token too, so the listener must never ask for it again (registration.ts).
 */
export function onTokenChange(listener: (token: DeviceToken) => void): () => void {
  const subscription = Notifications.addPushTokenListener((token) => {
    if (typeof token.data === 'string') listener({ type: platform, data: token.data });
  });
  return () => subscription.remove();
}

/** A tap on a notification: its `data` and an id that names this one tap. */
export type Tap = Readonly<{ id: string; data: unknown }>;

function tapOf(response: Notifications.NotificationResponse | null): Tap | null {
  if (response === null) return null;
  const { request } = response.notification;
  return { id: `${request.identifier}:${response.actionIdentifier}`, data: request.content.data };
}

/** The tap that opened the app, if one did. */
export function lastTap(): Tap | null {
  return tapOf(Notifications.getLastNotificationResponse());
}

/** Every notification that arrives while the app is open: its `data`. */
export function onArrive(listener: (data: unknown) => void): () => void {
  const subscription = Notifications.addNotificationReceivedListener((notification) =>
    listener(notification.request.content.data),
  );
  return () => subscription.remove();
}

/** Every tap while the app runs. */
export function onTap(listener: (tap: Tap) => void): () => void {
  const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
    const tap = tapOf(response);
    if (tap !== null) listener(tap);
  });
  return () => subscription.remove();
}
