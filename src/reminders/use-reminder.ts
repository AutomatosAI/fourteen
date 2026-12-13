// The daily dry question wired to the phone: its settings (schedule.ts) in the encrypted store, the
// phone's notification permission (read again each time the app comes back to the front, since
// the person may change it in the phone's settings), and the one scheduled notification, kept to
// what the plan says whenever any of them changes.

import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { withAsked, withDecline } from '../lib/ask-policy';
import { keptEntry, useKept } from '../lib/use-kept';
import { applyPlan, askPermission, permission, showWhileOpen } from './native';
import {
  REMINDER_FIRST,
  REMINDER_STORAGE_KEY,
  ReminderSettingsSchema,
  planOf,
  type Permission,
  type ReminderSettings,
} from './schedule';

export const reminderEntry = keptEntry(
  REMINDER_STORAGE_KEY,
  ReminderSettingsSchema,
  REMINDER_FIRST,
);

export function useReminderSettings(): ReminderSettings {
  return useKept(reminderEntry);
}

export function setReminder(next: ReminderSettings): void {
  reminderEntry.set(next);
}

/** The phone's notification permission (null until read), read again when the app returns to the front. */
export function usePermission(): Readonly<{
  permission: Permission | null;
  ask: () => Promise<void>;
}> {
  const [found, setFound] = useState<Permission | null>(null);
  const read = useCallback(() => {
    void permission().then(setFound);
  }, []);
  useEffect(() => {
    read();
    const watch = AppState.addEventListener('change', (state) => state === 'active' && read());
    return () => watch.remove();
  }, [read]);
  const ask = useCallback(async () => {
    const settings = reminderEntry.get();
    reminderEntry.set({ ...settings, ask: withAsked(settings.ask) });
    setFound(await askPermission());
  }, []);
  return { permission: found, ask };
}

/** "Not now" on Today's ask, dated now. */
export function declineReminder(now: number): void {
  const settings = reminderEntry.get();
  reminderEntry.set({ ...settings, ask: withDecline(settings.ask, now) });
}

/** Keeps the scheduled notification to the plan: mounted once, on Today. */
export function useReminderSchedule(
  doingDry: boolean | undefined,
  granted: Permission | null,
): void {
  const settings = useReminderSettings();
  const plan = planOf({ settings, doingDry, permission: granted ?? 'undetermined' });
  const key = plan.kind === 'none' ? 'none' : `${plan.hour}:${plan.minute}`;
  useEffect(() => {
    showWhileOpen();
  }, []);
  useEffect(() => {
    // before the targets and the permission are read there is nothing to decide: what the phone
    // holds stays
    if (doingDry === undefined || granted === null) return;
    void applyPlan(planOf({ settings: reminderEntry.get(), doingDry, permission: granted }));
  }, [key, doingDry, granted]);
}
