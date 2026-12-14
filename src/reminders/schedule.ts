// The daily dry question as a local notification (US-108, C-18): at 21:30 on the phone's clock
// unless the person moves it, every day, only for a person doing the dry days, only while today is
// a day with a dry question (the season running and Today's dry.today set), only once the
// phone allows notifications, and never while the person has it switched off. Scheduled on the
// phone; the question itself is never sent to a server. The time moves in quarter hours between
// 18:00 (when Today starts asking, dry-card.ts) and 23:45. The app's own ask comes first
// (src/lib/ask-policy.ts), on Today, once a dry answer has been given: the moment a reminder is
// first useful. It is the app's one ask for notifications (US-116): the same permission lets the
// group's pushes through (src/push), so a person is asked once, in the app's words, then by the
// system. A person not doing the dry days is asked once they have checked in
// (offerNotificationAsk). Pure.

import { z } from 'zod';

import { AskMemorySchema, NEVER_ASKED, offerAsk } from '../lib/ask-policy';
import { ASK_TODAY_FROM_HOUR } from '../today/dry-card';

export const REMINDER_STORAGE_KEY = 'fourteen.dry-question';

const MINUTES_PER_HOUR = 60;
export const STEP_MINUTES = 15;
export const EARLIEST_MINUTE = ASK_TODAY_FROM_HOUR * MINUTES_PER_HOUR;
export const LATEST_MINUTE = 23 * MINUTES_PER_HOUR + 45;
export const DEFAULT_MINUTE = 21 * MINUTES_PER_HOUR + 30;
const PAD = 2;

export const ReminderSettingsSchema = z.object({
  on: z.boolean(),
  /** Minutes after midnight on the phone's clock. */
  minute: z.number().int().min(EARLIEST_MINUTE).max(LATEST_MINUTE),
  ask: AskMemorySchema,
});
export type ReminderSettings = z.infer<typeof ReminderSettingsSchema>;

export const REMINDER_FIRST: ReminderSettings = Object.freeze({
  on: true,
  minute: DEFAULT_MINUTE,
  ask: NEVER_ASKED,
});

/** What the phone's notification settings say: allowed, refused, or never asked. */
export type Permission = 'granted' | 'denied' | 'undetermined';

export type ReminderPlan =
  Readonly<{ kind: 'none' }> | Readonly<{ kind: 'daily'; hour: number; minute: number }>;

export type PlanInput = Readonly<{
  settings: ReminderSettings;
  /** The person's targets say they are doing the dry days; undefined before they are read. */
  doingDry: boolean | undefined;
  /** Today asks the dry question (dryQuestionToday): the season running and dry.today set. */
  dryQuestionToday: boolean;
  permission: Permission;
}>;

/** Whether today is a day with a dry question, from Today's answer. */
export function dryQuestionToday(
  today: Readonly<{ season: Readonly<{ state: string }>; dry: Readonly<{ today: unknown }> }>,
): boolean {
  return today.season.state === 'running' && today.dry.today !== null;
}

/** Which notification the phone holds: the daily question, or none. */
export function planOf(input: PlanInput): ReminderPlan {
  const { settings, doingDry, permission } = input;
  if (!settings.on || doingDry !== true || permission !== 'granted') return { kind: 'none' };
  if (!input.dryQuestionToday) return { kind: 'none' };
  return {
    kind: 'daily',
    hour: Math.floor(settings.minute / MINUTES_PER_HOUR),
    minute: settings.minute % MINUTES_PER_HOUR,
  };
}

/** Whether Today offers the app's own ask now. */
export function offerReminderAsk(
  input: PlanInput & Readonly<{ answeredToday: boolean; now: number }>,
): boolean {
  return (
    input.doingDry === true &&
    input.dryQuestionToday &&
    input.settings.on &&
    input.permission === 'undetermined' &&
    input.answeredToday &&
    offerAsk(input.settings.ask, input.now)
  );
}

/**
 * Whether Today offers the app's one ask for notifications now: for a person doing the dry days,
 * on a day the dry question is asked, as offerReminderAsk says (the reminder and the group's
 * pushes together); for anyone else, and on a day with no dry question, once they have checked
 * in today (the group's pushes alone). The one ask memory either way.
 */
export function offerNotificationAsk(
  input: PlanInput & Readonly<{ answeredToday: boolean; checkedInToday: boolean; now: number }>,
): boolean {
  if (input.doingDry === true && input.dryQuestionToday) return offerReminderAsk(input);
  return (
    input.doingDry !== undefined &&
    input.permission === 'undetermined' &&
    input.checkedInToday &&
    offerAsk(input.settings.ask, input.now)
  );
}

export type ChatAskInput = Readonly<{
  /** The person has posted in the group chat in this launch. */
  posted: boolean;
  permission: Permission;
  /** The one ask memory (the reminder settings' `ask`), shared with Today's. */
  ask: ReminderSettings['ask'];
  now: number;
}>;

/**
 * Whether the group chat offers the app's one ask for notifications (the same card as Today's, the
 * same memory, so never a second prompt): once the person has posted in this launch, while the
 * phone has never been asked, as the ask policy allows. Before the season Today never offers it
 * (no dry question, no check-in), and a group already chatting would otherwise hear nothing.
 */
export function offerChatAsk(input: ChatAskInput): boolean {
  return input.posted && input.permission === 'undetermined' && offerAsk(input.ask, input.now);
}

export function canEarlier(settings: ReminderSettings): boolean {
  return settings.minute - STEP_MINUTES >= EARLIEST_MINUTE;
}

export function canLater(settings: ReminderSettings): boolean {
  return settings.minute + STEP_MINUTES <= LATEST_MINUTE;
}

export function earlier(settings: ReminderSettings): ReminderSettings {
  return canEarlier(settings) ? { ...settings, minute: settings.minute - STEP_MINUTES } : settings;
}

export function later(settings: ReminderSettings): ReminderSettings {
  return canLater(settings) ? { ...settings, minute: settings.minute + STEP_MINUTES } : settings;
}

/** "21:30". */
export function timeWords(minute: number): string {
  const pad = (value: number) => String(value).padStart(PAD, '0');
  return `${pad(Math.floor(minute / MINUTES_PER_HOUR))}:${pad(minute % MINUTES_PER_HOUR)}`;
}
