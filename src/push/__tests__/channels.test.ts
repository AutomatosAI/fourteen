// Android's notification channels (channels.ts): plain names, the server's push channel made on
// the phone (a push naming a channel the phone lacks is not shown), and both made before the
// system's prompt and the push token.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  ANDROID_CHANNELS,
  DRY_QUESTION_CHANNEL_ID,
  GROUP_CHANNEL_ID,
  TRAINING_DAY_CHANNEL_ID,
} from '../channels';
import { askPermission, applyPlan, makeAndroidChannels } from '../../reminders/native';

const notifications = vi.hoisted(() => ({
  cancelScheduledNotificationAsync: vi.fn(async (_: string) => undefined),
  scheduleNotificationAsync: vi.fn(async (_: unknown) => 'id'),
  setNotificationChannelAsync: vi.fn(async (_: string, __: unknown) => null),
  requestPermissionsAsync: vi.fn(async (_: unknown) => ({ status: 'granted' })),
  getPermissionsAsync: vi.fn(async () => ({ status: 'granted' })),
}));
const platform = vi.hoisted(() => ({ OS: 'android' }));

vi.mock('expo-notifications', () => ({
  ...notifications,
  AndroidImportance: { DEFAULT: 3, HIGH: 4 },
  SchedulableTriggerInputTypes: { DAILY: 'daily' },
}));
vi.mock('react-native', () => ({ Platform: platform }));

const SERVER_PUSH = path.resolve(__dirname, '../../../server/src/push/expo.ts');

beforeEach(() => {
  vi.clearAllMocks();
  platform.OS = 'android';
});

describe('the channels', () => {
  // PRD-004 US-405 added the third: a reminder to train is neither the dry question nor the group's
  it('are the daily question, the group and the training days, each with a plain name', () => {
    expect(ANDROID_CHANNELS.map((channel) => channel.id)).toEqual([
      DRY_QUESTION_CHANNEL_ID,
      GROUP_CHANNEL_ID,
      TRAINING_DAY_CHANNEL_ID,
    ]);
    ANDROID_CHANNELS.forEach(({ name }) => {
      expect(name).toMatch(/^[A-Z][A-Za-z ?’']{2,40}$/);
    });
  });

  it('the group channel is the one the server names on every push', () => {
    const server = readFileSync(SERVER_PUSH, 'utf8');
    expect(/export const PUSH_CHANNEL_ID = '([^']+)'/.exec(server)?.[1]).toBe(GROUP_CHANNEL_ID);
  });
});

describe('making them on the phone', () => {
  it('makes each on Android, the group at high importance', async () => {
    await makeAndroidChannels();
    expect(notifications.setNotificationChannelAsync.mock.calls).toEqual([
      [DRY_QUESTION_CHANNEL_ID, { name: ANDROID_CHANNELS[0]?.name, importance: 3 }],
      [GROUP_CHANNEL_ID, { name: ANDROID_CHANNELS[1]?.name, importance: 4 }],
      [TRAINING_DAY_CHANNEL_ID, { name: ANDROID_CHANNELS[2]?.name, importance: 3 }],
    ]);
  });

  it('makes none on an iPhone', async () => {
    platform.OS = 'ios';
    await makeAndroidChannels();
    expect(notifications.setNotificationChannelAsync).not.toHaveBeenCalled();
  });

  it('makes each before the system’s prompt (Android 13 shows it only once one exists)', async () => {
    await askPermission();
    const made = notifications.setNotificationChannelAsync.mock.invocationCallOrder;
    const asked = notifications.requestPermissionsAsync.mock.invocationCallOrder[0] ?? 0;
    expect(made).toHaveLength(3);
    made.forEach((order) => expect(order).toBeLessThan(asked));
  });

  it('schedules the daily question in its own channel', async () => {
    await applyPlan({ kind: 'daily', hour: 21, minute: 30 });
    expect(notifications.scheduleNotificationAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        trigger: expect.objectContaining({ channelId: DRY_QUESTION_CHANNEL_ID }),
      }),
    );
  });
});
