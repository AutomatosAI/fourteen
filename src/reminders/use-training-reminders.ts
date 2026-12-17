// The training days' reminders wired to the phone (training-days.ts, PRD-004 US-405): the switch in
// the encrypted store, and the notifications kept to this week's and the next one's plan, the
// person's check-ins, their quiet hours and the phone's permission, whenever any of them changes.
// Mounted once, on Today, which stays mounted under the week screen. A week not read yet, or not
// readable with no signal, keeps the reminders the phone has. It never asks for the permission.

import { useEffect } from 'react';

import { useAuthSession } from '../auth/AuthRoot';
import { weeksFrom } from '../dinners/week';
import { keptEntry, useKept } from '../lib/use-kept';
import { useNotifications } from '../push/use-notifications';
import { NOTIFICATIONS_FIRST } from '../push/schemas';
import { liveInSession } from '../session/generation';
import type { Today } from '../today/schemas';
import { useWeekPlan } from '../week-plan/use-week-plan';
import { applyTrainingDays } from './native';
import type { Permission } from './schedule';
import {
  TRAINING_REMINDER_FIRST,
  TRAINING_REMINDER_STORAGE_KEY,
  trainedOn,
  trainingReminders,
  TrainingReminderSchema,
  type TrainingReminderSettings,
} from './training-days';

const entry = keptEntry(
  TRAINING_REMINDER_STORAGE_KEY,
  TrainingReminderSchema,
  TRAINING_REMINDER_FIRST,
);

export function useTrainingReminder(): TrainingReminderSettings {
  return useKept(entry);
}

export function setTrainingReminder(on: boolean): void {
  entry.set({ on });
}

export function useTrainingReminders(today: Today, permission: Permission | null): void {
  const { on } = useTrainingReminder();
  const { currentSession } = useAuthSession();
  const { current, next } = weeksFrom(today.date);
  const thisWeek = useWeekPlan(current).data;
  const nextWeek = useWeekPlan(next).data;
  const settings = useNotifications().data;
  useEffect(() => {
    const read = [thisWeek, nextWeek].filter((plan) => plan !== undefined);
    if (permission === null || (on && read.length === 0)) return;
    const wanted = trainingReminders({
      days: read.flatMap((plan) => plan.days),
      trained: trainedOn(today),
      quiet: (settings ?? NOTIFICATIONS_FIRST).quietHours,
      on,
      permission,
      nowMs: Date.now(),
    });
    void applyTrainingDays(
      wanted,
      on ? read.map((plan) => plan.week) : null,
      liveInSession(currentSession),
    );
  }, [currentSession, on, permission, settings, thisWeek, nextWeek, today]);
}
