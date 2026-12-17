// The daily dry question on the phone (US-108), through expo-notifications: the permission, the
// system's prompt, and the one scheduled notification (by its own identifier, so a change replaces
// it and Sign out removes it). Local only: no push token is asked for or registered here (that is
// src/push, which shares this module's permission). Android shows it in its own channel; that
// channel and the group's pushes' one (src/push/channels.ts) are made before the system's prompt
// (Android 13 shows the prompt only once a channel exists) and before the push token. A
// notification that comes while the app is open shows as a banner, but for a push about the group
// whose chat is on screen (src/push/on-screen.ts). schedule.ts holds the rules, and the screens pass
// its plan here; __tests__/native.test.ts holds the scheduling over a fake of the library. A plan
// applied after the person left (src/session/generation.ts) schedules nothing. The reminders on the
// days the person plans to train (PRD-004 US-405, training-days.ts) are held the same way, one a
// day, each by its own identifier.

import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { logger } from '../lib/logger';
import {
  ANDROID_CHANNELS,
  DRY_QUESTION_CHANNEL_ID,
  TRAINING_DAY_CHANNEL_ID,
} from '../push/channels';
import { chatOnScreen, showsBanner } from '../push/on-screen';
import { ALWAYS_LIVE, type Live } from '../session/generation';
import type { Permission, ReminderPlan } from './schedule';
import { REMINDER_COPY } from './strings';
import { doomedReminders, TRAINING_REMINDER_PREFIX, type TrainingReminder } from './training-days';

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

/**
 * Makes the phone hold exactly what the plan says: the daily question at its time, or none. */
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

/** Removes the question, from anywhere in the app; a leave removes every reminder (below). */
export async function cancelReminder(): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(REMINDER_ID);
}

// The training days' reminders (training-days.ts). One change at a time, in order: a cancel asked
// for while a change is being made runs after it, so nothing is scheduled behind a leave's back.
let changes: Promise<void> = Promise.resolve();

function inTurn(change: () => Promise<void>): Promise<void> {
  const run = changes.then(change);
  changes = run.catch(() => undefined);
  return run;
}

async function heldReminders(): Promise<readonly string[]> {
  const held = await Notifications.getAllScheduledNotificationsAsync();
  return held.map((request) => request.identifier);
}

async function holdTrainingDays(
  wanted: readonly TrainingReminder[],
  weeks: readonly string[] | null,
  live: Live,
): Promise<void> {
  for (const id of doomedReminders(await heldReminders(), wanted, weeks))
    await Notifications.cancelScheduledNotificationAsync(id);
  if (wanted.length === 0 || !live()) return;
  await makeAndroidChannels();
  for (const { id, at, words } of wanted) {
    if (!live()) return;
    await Notifications.scheduleNotificationAsync({
      identifier: id,
      content: { title: words },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: at,
        channelId: TRAINING_DAY_CHANNEL_ID,
      },
    });
  }
}

/**
 * Makes the phone hold exactly these reminders for the weeks read; another week's are left, unless
 * `weeks` is null, for every week.
 */
export function applyTrainingDays(
  wanted: readonly TrainingReminder[],
  weeks: readonly string[] | null,
  live: Live = ALWAYS_LIVE,
): Promise<void> {
  return inTurn(() => holdTrainingDays(wanted, weeks, live)).catch((error: unknown) =>
    logger.warn('[reminders] could not schedule the training days', classOf(error)),
  );
}

async function cancelTrainingDays(): Promise<void> {
  const held = await heldReminders();
  for (const id of held.filter((each) => each.startsWith(TRAINING_REMINDER_PREFIX)))
    await Notifications.cancelScheduledNotificationAsync(id);
}

/**
 * Every reminder off the phone, the dry question's and the training days': Sign out, delete all, and
 * leaving the last group. Each is tried whatever the other does; a failure rejects at the end.
 */
export async function cancelAllReminders(): Promise<void> {
  const tried = await Promise.allSettled([cancelReminder(), inTurn(cancelTrainingDays)]);
  const failed = tried.find((each) => each.status === 'rejected');
  if (failed !== undefined) throw failed.reason;
}
