// The daily dry question on the phone (native.ts) over a fake of expo-notifications: the plan held
// exactly (replaced by its own identifier, or none), and a plan applied after the person left
// schedules nothing (review: work after a leave).

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { advanceGeneration, liveNow } from '../../session/generation';

import { applyPlan, cancelReminder } from '../native';
const notifications = vi.hoisted(() => ({
  cancelScheduledNotificationAsync: vi.fn(async (_: string) => undefined),
  scheduleNotificationAsync: vi.fn(async (_: unknown) => 'id'),
  setNotificationChannelAsync: vi.fn(async () => null),
}));

vi.mock('expo-notifications', () => ({
  ...notifications,
  AndroidImportance: { DEFAULT: 3, HIGH: 4 },
  SchedulableTriggerInputTypes: { DAILY: 'daily' },
}));
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));

beforeEach(() => {
  vi.clearAllMocks();
});

const DAILY = { kind: 'daily', hour: 21, minute: 30 } as const;

describe('holding the plan', () => {
  it('replaces the question by its own identifier, at the plan’s time', async () => {
    await applyPlan(DAILY);
    expect(notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(
      'fourteen.dry-question',
    );
    expect(notifications.scheduleNotificationAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        identifier: 'fourteen.dry-question',
        trigger: expect.objectContaining({ hour: 21, minute: 30 }),
      }),
    );
  });

  it('none: the question goes and nothing is scheduled', async () => {
    await applyPlan({ kind: 'none' });
    expect(notifications.cancelScheduledNotificationAsync).toHaveBeenCalledOnce();
    expect(notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('removes the question from anywhere: Sign out, or leaving the group', async () => {
    await cancelReminder();
    expect(notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(
      'fourteen.dry-question',
    );
  });
});

describe('a leave while the plan is applied (review)', () => {
  it('schedules nothing once the person has left', async () => {
    const live = liveNow();
    notifications.cancelScheduledNotificationAsync.mockImplementationOnce(async () => {
      advanceGeneration();
      return undefined;
    });
    await applyPlan(DAILY, live);
    expect(notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  });
});
