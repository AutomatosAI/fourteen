// The daily dry question on the phone (US-108), through expo-notifications: the permission, the
// system's prompt, and the one scheduled notification (by its own identifier, so a change replaces
// it and Sign out removes it). Local only: no push token is asked for or registered here (that is
// src/push, which shares this module's permission). Android shows it in its own channel; that
// channel and the group's pushes' one (src/push/channels.ts) are made before the system's prompt
// (Android 13 shows the prompt only once a channel exists) and before the push token. A
// notification that comes while the app is open shows as a banner, but for a push about the group
// whose chat is on screen (src/push/on-screen.ts). schedule.ts holds the rules, and the screens pass
// its plan here; __tests__/native.test.ts holds the scheduling over a fake of the library. A plan
// applied after the person left (src/session/generation.ts) schedules nothing.

import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { logger } from '../lib/logger';
import { ANDROID_CHANNELS, DRY_QUESTION_CHANNEL_ID } from '../push/channels';
import { chatOnScreen, showsBanner } from '../push/on-screen';
import { ALWAYS_LIVE, type Live } from '../session/generation';
import type { Permission, ReminderPlan } from './schedule';
import { REMINDER_COPY } from './strings';

const REMINDER_ID = 'fourteen.dry-question';

const classOf = (error: unknown) => (error instanceof Error ? error.name : typeof error);

const PERMISSION_OF: Readonly<Record<string, Permission>> = Object.freeze({
  granted: 'granted',
  denied: 'denied',
});

let handled = false;

/**
 * A notification that arrives while the app is open shows as a banner, with no sound or badge;
 * a push about the group whose chat is on screen shows none (src/push/on-screen.ts): the chat
 * reads it in at once.
 */
export function showWhileOpen(): void {
  if (handled) return;
  handled = true;
  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const banner = showsBanner(
        notification.request.content.data,
        chatOnScreen()?.groupId ?? null,
      );
      return {
        shouldShowBanner: banner,
        shouldShowList: banner,
        shouldPlaySound: false,
        shouldSetBadge: false,
      };
    },
  });
}

/** Makes every channel the app shows notifications in (Android only; making one again is safe). */
export async function makeAndroidChannels(): Promise<void> {
  if (Platform.OS !== 'android') return;
  for (const { id, name, importance } of ANDROID_CHANNELS) {
    await Notifications.setNotificationChannelAsync(id, {
      name,
      importance:
        importance === 'high'
          ? Notifications.AndroidImportance.HIGH
          : Notifications.AndroidImportance.DEFAULT,
    });
  }
}

export async function permission(): Promise<Permission> {
  try {
    const { status } = await Notifications.getPermissionsAsync();
    return PERMISSION_OF[status] ?? 'undetermined';
  } catch (error) {
    logger.warn('[reminders] could not read the notification permission', classOf(error));
    return 'undetermined';
  }
}

/** The system's prompt; what the phone says after it. */
export async function askPermission(): Promise<Permission> {
  try {
    await makeAndroidChannels();
    await Notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowSound: true, allowBadge: false },
    });
  } catch (error) {
    logger.warn('[reminders] the notification prompt did not open', classOf(error));
  }
  return permission();
}

/** Makes the phone hold exactly what the plan says: the daily question at its time, or none. */
export async function applyPlan(plan: ReminderPlan, live: Live = ALWAYS_LIVE): Promise<void> {
  try {
    await Notifications.cancelScheduledNotificationAsync(REMINDER_ID);
    if (plan.kind === 'none' || !live()) return;
    await makeAndroidChannels();
    if (!live()) return;
    await Notifications.scheduleNotificationAsync({
      identifier: REMINDER_ID,
      content: { title: REMINDER_COPY.title, body: REMINDER_COPY.body },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: plan.hour,
        minute: plan.minute,
        channelId: DRY_QUESTION_CHANNEL_ID,
      },
    });
  } catch (error) {
    logger.warn('[reminders] could not schedule the dry question', classOf(error));
  }
}

/**
 * Removes the question: Sign out (leave.ts) and leaving the group (no season, no question), from
 * anywhere in the app, Today on screen or not.
 */
export async function cancelReminder(): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(REMINDER_ID);
}
