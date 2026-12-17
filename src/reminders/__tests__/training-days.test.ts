// The reminders on the days the person plans to train (PRD-004 US-405): their times on the phone's
// clock, out of quiet hours, none for a day done, gone by, refused or switched off, what the phone
// cancels when the plan changes, words that name nobody, and where the screens and a leave use them.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { PHONE_CHOICES } from '../../session/leave';
import { today } from '../../today/__tests__/fixtures';
import { TRAINING_REMINDER_COPY } from '../strings';
import {
  doomedReminders,
  reminderMinute,
  trainedOn,
  TRAINING_REMINDER_FIRST,
  TRAINING_REMINDER_STORAGE_KEY,
  trainingReminders,
} from '../training-days';

const source = (path: string) => readFileSync(join(process.cwd(), path), 'utf8');
const QUIET = { from: '22:00', to: '07:00' } as const;
const clock = (hour: number, minute = 0) => hour * 60 + minute;
// A Sunday in mid-January, at noon on the phone's clock.
const ASK = {
  days: [
    { date: '2027-01-17', part: 'evening' },
    { date: '2027-01-18', part: 'morning' },
    { date: '2027-01-20', part: 'midday' },
  ],
  trained: [],
  quiet: QUIET,
  on: true,
  permission: 'granted',
  nowMs: new Date(2027, 0, 17, 12, 0).getTime(),
} as const;

describe('when each reminder comes', () => {
  it('is 07:30, 11:30 or 17:30 on the phone’s clock, by the part', () => {
    const made = trainingReminders(ASK).map(({ id, at, words }) => [id, at, words]);
    expect(made).toEqual([
      ['fourteen.training-day.2027-01-17', new Date(2027, 0, 17, 17, 30), 'Training this evening.'],
      ['fourteen.training-day.2027-01-18', new Date(2027, 0, 18, 7, 30), 'Training this morning.'],
      ['fourteen.training-day.2027-01-20', new Date(2027, 0, 20, 11, 30), 'Training at midday.'],
    ]);
  });

  it('waits for the quiet hours to end, while that is in its part of the day', () => {
    expect(reminderMinute('morning', { from: '22:00', to: '08:30' })).toBe(clock(8, 30));
    expect(reminderMinute('midday', { from: '09:00', to: '13:00' })).toBe(clock(13));
  });

  it('counts the minute they start as quiet, and the minute they end as not', () => {
    expect(reminderMinute('evening', { from: '17:30', to: '07:00' })).toBe(clock(17, 15));
    expect(reminderMinute('morning', { from: '22:00', to: '07:30' })).toBe(clock(7, 30));
  });

  it('comes before they start when they outlast the part; not at all when that was yesterday', () => {
    expect(reminderMinute('evening', { from: '17:00', to: '07:00' })).toBe(clock(16, 45));
    expect(reminderMinute('morning', { from: '20:00', to: '12:00' })).toBeNull();
    expect(reminderMinute('morning', { from: '00:00', to: '12:00' })).toBeNull();
  });

  it('never lands in the quiet hours, whatever they are', () => {
    const clocks = Array.from({ length: 48 }, (_, half) => half * 30);
    const pad = (value: number) => String(value).padStart(2, '0');
    const words = (minute: number) => `${pad(Math.floor(minute / 60))}:${pad(minute % 60)}`;
    const held = (['morning', 'midday', 'evening'] as const).flatMap((part) =>
      clocks.flatMap((from) =>
        clocks
          .filter((to) => to !== from)
          .filter((to) => {
            const minute = reminderMinute(part, { from: words(from), to: words(to) });
            if (minute === null) return false;
            return from < to ? minute >= from && minute < to : minute >= from || minute < to;
          }),
      ),
    );
    expect(held).toEqual([]);
  });

  it('keeps its own time with the quiet hours off', () => {
    expect(reminderMinute('evening', null)).toBe(clock(17, 30));
  });
});

describe('when there is none', () => {
  it('for a day trained on already', () => {
    const dates = trainingReminders({ ...ASK, trained: ['2027-01-17'] }).map((each) => each.date);
    expect(dates).toEqual(['2027-01-18', '2027-01-20']);
  });

  it('for a time gone by', () => {
    const nowMs = new Date(2027, 0, 17, 17, 30).getTime();
    expect(trainingReminders({ ...ASK, nowMs })).toHaveLength(2);
  });

  it('while the phone does not allow notifications, or the person has it off', () => {
    expect(trainingReminders({ ...ASK, permission: 'denied' })).toEqual([]);
    expect(trainingReminders({ ...ASK, permission: 'undetermined' })).toEqual([]);
    expect(trainingReminders({ ...ASK, on: false })).toEqual([]);
  });

  it('reads the person’s own check-in of today, never a friend’s', () => {
    const day = today();
    const tick = (yours: boolean) => ({
      ...day,
      week: null,
      group: {
        ...day.group,
        trainedToday: day.group.trainedToday.map((each) => ({
          ...each,
          trained: each.you === yours,
        })),
      },
    });
    expect(trainedOn(tick(true))).toEqual([day.date]);
    expect(trainedOn(tick(false))).toEqual([]);
  });
});

describe('the phone held to the plan', () => {
  const held = [
    'fourteen.training-day.2027-01-17',
    'fourteen.training-day.2027-01-19',
    'fourteen.dry-question',
  ];

  it('cancels a day taken out or moved, in the weeks read only', () => {
    const wanted = trainingReminders(ASK);
    expect(doomedReminders(held, wanted, ['2027-01-18'])).toEqual([held[1]]);
    expect(doomedReminders(held, [], ['2027-01-11'])).toEqual([held[0]]);
    expect(doomedReminders(held, [], [])).toEqual([]);
  });

  it('cancels every training day, and never the dry question, when switched off', () => {
    expect(doomedReminders(held, [], null)).toEqual(held.slice(0, 2));
  });
});

describe('the switch and the words', () => {
  it('is on to start with, and goes with Sign out', () => {
    expect(TRAINING_REMINDER_FIRST).toEqual({ on: true });
    expect(PHONE_CHOICES).not.toContain(TRAINING_REMINDER_STORAGE_KEY);
  });

  it('are fixed lines that name nobody', () => {
    expect(Object.values(TRAINING_REMINDER_COPY.words)).toEqual([
      'Training this morning.',
      'Training at midday.',
      'Training this evening.',
    ]);
    expect(TRAINING_REMINDER_COPY.switchTitle).toBe('Remind me on the day');
    expect(TRAINING_REMINDER_COPY.switchDetail).toBe(
      'A notification on this phone. Nothing is sent to anyone.',
    );
  });

  it('never ask for the permission: the app’s one ask is elsewhere', () => {
    for (const file of ['training-days.ts', 'use-training-reminders.ts'])
      expect(source(`src/reminders/${file}`)).not.toMatch(/askPermission|requestPermission/);
  });

  it('are held from Today for the session it is in, and switched in Settings', () => {
    expect(source('src/today/TodayAsks.tsx')).toContain('useTrainingReminders(today, permission)');
    expect(source('src/reminders/use-training-reminders.ts')).toContain(
      'liveInSession(currentSession)',
    );
    expect(source('src/reminders/ReminderSection.tsx')).toMatch(
      /weekOffered \? \(\s*<SwitchRow\s+title=\{TRAINING_REMINDER_COPY\.switchTitle\}/,
    );
  });

  it('go whole on Sign out and delete all, on leaving the last group, and on being removed', () => {
    expect(source('src/session/use-leave.ts')).toContain('cancelScheduled: cancelAllReminders');
    for (const file of ['use-leaving.ts', 'use-no-longer-in.ts'])
      expect(source(`src/leaving/${file}`)).toContain('cancelReminder: cancelAllReminders');
  });
});
