// The daily dry question (schedule.ts): scheduled only for a person doing the dry days, with it on
// and the phone allowing it; the app's own ask on Today once a dry answer is given; the time moved
// in quarter hours between 18:00 and 23:45.

import { describe, expect, it } from 'vitest';

import { NEVER_ASKED, withAsked, withDecline } from '../../lib/ask-policy';
import {
  canEarlier,
  canLater,
  DEFAULT_MINUTE,
  earlier,
  EARLIEST_MINUTE,
  LATEST_MINUTE,
  later,
  dryQuestionToday,
  offerReminderAsk,
  planOf,
  REMINDER_FIRST,
  ReminderSettingsSchema,
  timeWords,
} from '../schedule';

const NOW = new Date(2027, 0, 17, 20, 0).getTime();
const ASK = {
  settings: REMINDER_FIRST,
  doingDry: true,
  dryQuestionToday: true,
  permission: 'undetermined',
  answeredToday: true,
  now: NOW,
} as const;

describe('the plan', () => {
  it('holds no notification on a day without a dry question (review: the season counts)', () => {
    const granted = { settings: REMINDER_FIRST, doingDry: true, permission: 'granted' } as const;
    expect(planOf({ ...granted, dryQuestionToday: false })).toEqual({ kind: 'none' });
    expect(planOf({ ...granted, dryQuestionToday: true }).kind).toBe('daily');
  });

  it('a day with a dry question: the season running and dry.today set', () => {
    const day = { date: '2027-01-17', answer: null, answeredAt: null };
    expect(dryQuestionToday({ season: { state: 'running' }, dry: { today: day } })).toBe(true);
    expect(dryQuestionToday({ season: { state: 'running' }, dry: { today: null } })).toBe(false);
    expect(dryQuestionToday({ season: { state: 'before' }, dry: { today: day } })).toBe(false);
    expect(dryQuestionToday({ season: { state: 'ended' }, dry: { today: null } })).toBe(false);
  });

  it('is 21:30 daily by default for a person doing the dry days, once allowed', () => {
    expect(DEFAULT_MINUTE).toBe(21 * 60 + 30);
    expect(
      planOf({
        dryQuestionToday: true,
        settings: REMINDER_FIRST,
        doingDry: true,
        permission: 'granted',
      }),
    ).toEqual({
      kind: 'daily',
      hour: 21,
      minute: 30,
    });
  });

  it('is nothing when off, not doing the dry days, not known yet, or not allowed', () => {
    const none = { kind: 'none' };
    expect(
      planOf({
        dryQuestionToday: true,
        settings: { ...REMINDER_FIRST, on: false },
        doingDry: true,
        permission: 'granted',
      }),
    ).toEqual(none);
    expect(
      planOf({
        dryQuestionToday: true,
        settings: REMINDER_FIRST,
        doingDry: false,
        permission: 'granted',
      }),
    ).toEqual(none);
    expect(
      planOf({
        dryQuestionToday: true,
        settings: REMINDER_FIRST,
        doingDry: undefined,
        permission: 'granted',
      }),
    ).toEqual(none);
    expect(
      planOf({
        dryQuestionToday: true,
        settings: REMINDER_FIRST,
        doingDry: true,
        permission: 'denied',
      }),
    ).toEqual(none);
    expect(
      planOf({
        dryQuestionToday: true,
        settings: REMINDER_FIRST,
        doingDry: true,
        permission: 'undetermined',
      }),
    ).toEqual(none);
  });

  it('follows the time chosen', () => {
    expect(
      planOf({
        dryQuestionToday: true,
        settings: later(REMINDER_FIRST),
        doingDry: true,
        permission: 'granted',
      }),
    ).toEqual({
      kind: 'daily',
      hour: 21,
      minute: 45,
    });
  });
});

describe('the app’s own ask', () => {
  it('comes once the day’s answer is given, before the system has been asked', () => {
    expect(offerReminderAsk(ASK)).toBe(true);
    expect(offerReminderAsk({ ...ASK, answeredToday: false })).toBe(false);
    expect(offerReminderAsk({ ...ASK, permission: 'granted' })).toBe(false);
    expect(offerReminderAsk({ ...ASK, permission: 'denied' })).toBe(false);
    expect(offerReminderAsk({ ...ASK, doingDry: false })).toBe(false);
    expect(offerReminderAsk({ ...ASK, settings: { ...REMINDER_FIRST, on: false } })).toBe(false);
  });

  it('keeps to the ask policy', () => {
    const declined = { ...REMINDER_FIRST, ask: withDecline(NEVER_ASKED, NOW) };
    expect(offerReminderAsk({ ...ASK, settings: declined })).toBe(false);
    expect(
      offerReminderAsk({ ...ASK, settings: { ...REMINDER_FIRST, ask: withAsked(NEVER_ASKED) } }),
    ).toBe(false);
  });
});

describe('the time', () => {
  it('moves in quarter hours and stops at 18:00 and 23:45', () => {
    const first = { ...REMINDER_FIRST, minute: EARLIEST_MINUTE };
    const last = { ...REMINDER_FIRST, minute: LATEST_MINUTE };
    expect(canEarlier(first)).toBe(false);
    expect(earlier(first)).toBe(first);
    expect(canLater(last)).toBe(false);
    expect(later(last)).toBe(last);
    expect(earlier(REMINDER_FIRST).minute).toBe(DEFAULT_MINUTE - 15);
  });

  it('reads as the phone’s clock', () => {
    expect(timeWords(DEFAULT_MINUTE)).toBe('21:30');
    expect(timeWords(EARLIEST_MINUTE)).toBe('18:00');
    expect(timeWords(LATEST_MINUTE)).toBe('23:45');
  });

  it('keeps only a time it can offer', () => {
    expect(ReminderSettingsSchema.safeParse(REMINDER_FIRST).success).toBe(true);
    expect(ReminderSettingsSchema.safeParse({ ...REMINDER_FIRST, minute: 9 * 60 }).success).toBe(
      false,
    );
  });
});
