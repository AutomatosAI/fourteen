// The daily dry question on the phone (US-108), through expo-notifications: the permission, the
// system's prompt, and the one scheduled notification (by its own identifier, so a change replaces
// it and Sign out removes it). Local only: no push token is asked for or registered here; push is a
// later slice and will use this module. Android shows it in its own channel, made before the
// system's prompt (Android 13 shows the prompt only once a channel exists). A notification that
// comes while the app is open shows as a banner. schedule.ts holds the rules, and the screens pass
// its plan here; __tests__/native.test.ts holds the scheduling over a fake of the library. A plan
// applied after the person left (src/session/generation.ts) schedules nothing.

import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { logger } from '../lib/logger';
import { ALWAYS_LIVE, type Live } from '../session/generation';
import type { Permission, ReminderPlan } from './schedule';
import { REMINDER_COPY } from './strings';

const REMINDER_ID = 'fourteen.dry-question';
const CHANNEL_ID = 'dry-question';

const classOf = (error: unknown) => (error instanceof Error ? error.name : typeof error);

const PERMISSION_OF: Readonly<Record<string, Permission>> = Object.freeze({
  granted: 'granted',
  denied: 'denied',
});

let handled = false;

/** A notification that arrives while the app is open shows as a banner, with no sound or badge. */
export function showWhileOpen(): void {
  if (handled) return;
  handled = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

async function channel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: REMINDER_COPY.channel,
    importance: Notifications.AndroidImportance.DEFAULT,
  });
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
    await channel();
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
    await channel();
    if (!live()) return;
    await Notifications.scheduleNotificationAsync({
      identifier: REMINDER_ID,
      content: { title: REMINDER_COPY.title, body: REMINDER_COPY.body },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: plan.hour,
        minute: plan.minute,
        channelId: CHANNEL_ID,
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
