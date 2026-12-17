// The training days' reminders on the phone (native.ts, PRD-004 US-405) over a fake of
// expo-notifications that keeps what is scheduled: the plan held exactly, changes one at a time, and
// a leave that takes every reminder, one being made at that moment included.

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { advanceGeneration, liveInSession } from '../../session/generation';
import { applyPlan, applyTrainingDays, cancelAllReminders } from '../native';
import type { TrainingReminder } from '../training-days';

const phone = vi.hoisted(() => ({ held: new Map<string, unknown>() }));
const notifications = vi.hoisted(() => ({
  getAllScheduledNotificationsAsync: vi.fn(async () =>
    [...phone.held.keys()].map((identifier) => ({ identifier })),
  ),
  cancelScheduledNotificationAsync: vi.fn(async (id: string) => void phone.held.delete(id)),
  scheduleNotificationAsync: vi.fn(async (request: { identifier: string }) => {
    phone.held.set(request.identifier, request);
    return request.identifier;
  }),
  setNotificationChannelAsync: vi.fn(async () => null),
}));

vi.mock('expo-notifications', () => ({
  ...notifications,
  AndroidImportance: { DEFAULT: 3, HIGH: 4 },
  SchedulableTriggerInputTypes: { DAILY: 'daily', DATE: 'date' },
}));
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));

const WEEK = '2027-01-18';
const DAILY = { kind: 'daily', hour: 21, minute: 30 } as const;
const idOf = (date: string) => `fourteen.training-day.${date}`;
const reminder = (date: string): TrainingReminder => ({
  id: idOf(date),
  date,
  at: new Date(2027, 0, Number(date.slice(-2)), 17, 30),
  words: 'Training this evening.',
});
const heldIds = () => [...phone.held.keys()].sort();

beforeEach(() => {
  vi.clearAllMocks();
  phone.held.clear();
});

describe('holding the training days', () => {
  it('schedules each once, at its moment, with its fixed line alone', async () => {
    await applyTrainingDays([reminder('2027-01-19')], [WEEK]);
    await applyTrainingDays([reminder('2027-01-19')], [WEEK]);
    expect([...phone.held.values()]).toEqual([
      {
        identifier: idOf('2027-01-19'),
        content: { title: 'Training this evening.' },
        trigger: { type: 'date', date: new Date(2027, 0, 19, 17, 30), channelId: 'training-day' },
      },
    ]);
  });

  it('moves with the plan, and leaves the dry question and a week not read', async () => {
    await applyPlan(DAILY);
    await applyTrainingDays([reminder('2027-01-19'), reminder('2027-01-26')], [WEEK, '2027-01-25']);
    await applyTrainingDays([reminder('2027-01-21')], [WEEK]);
    expect(heldIds()).toEqual(['fourteen.dry-question', idOf('2027-01-21'), idOf('2027-01-26')]);
  });

  it('never throws when the phone refuses, and the next change still goes through', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    notifications.getAllScheduledNotificationsAsync.mockRejectedValueOnce(new Error('Sam'));
    await expect(applyTrainingDays([reminder('2027-01-19')], [WEEK])).resolves.toBeUndefined();
    expect(JSON.stringify(warn.mock.calls)).not.toContain('Sam');
    warn.mockRestore();
    await applyTrainingDays([reminder('2027-01-19')], [WEEK]);
    expect(heldIds()).toHaveLength(1);
  });
});

describe('a leave', () => {
  it('takes every reminder, one being made at that moment included', async () => {
    await applyPlan(DAILY);
    const making = applyTrainingDays([reminder('2027-01-19'), reminder('2027-01-21')], [WEEK]);
    await Promise.all([making, cancelAllReminders()]);
    expect(heldIds()).toEqual([]);
  });

  it('leaves nothing from a change asked for before it and made after it', async () => {
    const session = { id: 'session-1' as string | null };
    const live = liveInSession(() => session.id);
    const other = liveInSession(() => 'session-1');
    session.id = null;
    await applyTrainingDays([reminder('2027-01-19')], [WEEK], live);
    advanceGeneration();
    await applyTrainingDays([reminder('2027-01-19')], [WEEK], other);
    expect(notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('stops part way when the person leaves while the days are being set', async () => {
    const live = liveInSession(() => 'session-1');
    notifications.scheduleNotificationAsync.mockImplementationOnce(async ({ identifier }) => {
      advanceGeneration();
      return identifier;
    });
    await applyTrainingDays([reminder('2027-01-19'), reminder('2027-01-21')], [WEEK], live);
    expect(notifications.scheduleNotificationAsync).toHaveBeenCalledOnce();
  });

  it('takes the training days when the dry question cannot go, and says it failed', async () => {
    await applyTrainingDays([reminder('2027-01-19')], [WEEK]);
    notifications.cancelScheduledNotificationAsync.mockRejectedValueOnce(new Error('refused'));
    await expect(cancelAllReminders()).rejects.toThrow('refused');
    expect(heldIds()).toEqual([]);
  });
});
