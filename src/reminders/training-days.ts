// A reminder on each day the person plans to train (PRD-004 US-405): "Training this evening.", at
// 07:30, 11:30 or 17:30 on the phone's clock by the part of the day, on the phone only. It names
// nobody: it is set days ahead, and a friend may stop sharing before it fires. Out of the person's
// quiet hours: when they hold its time, it waits for their end while that is still in its part of the
// day, else it comes just before they start, else there is none. None for a day trained on already,
// for a time gone by, while the phone does not allow notifications (it never asks), or while the
// person has it off in Settings. The quiet hours are kept on the group's clock and read here as the
// phone's. Pure: native.ts holds the phone to it.

import { z } from 'zod';

import { mondayOf, partsOf } from '../lib/calendar';
import { minutesOf } from '../push/quiet-hours';
import type { QuietHours } from '../push/schemas';
import type { PlanPart, Today } from '../today/schemas';
import type { Permission } from './schedule';
import { TRAINING_REMINDER_COPY } from './strings';

export const TRAINING_REMINDER_STORAGE_KEY = 'fourteen.training-reminder';
/** Each reminder's identifier is this and its date, so a change to a day replaces its own. */
export const TRAINING_REMINDER_PREFIX = 'fourteen.training-day.';

const MINUTES_PER_HOUR = 60;
const at = (hour: number, minute = 0) => hour * MINUTES_PER_HOUR + minute;
/** How long before quiet hours start a reminder they would hold comes. */
const BEFORE_QUIET_MINUTES = 15;

/** When each part's reminder comes, and the last minute its words are still true. */
export const PART_TIMES: Readonly<Record<PlanPart, Readonly<{ at: number; until: number }>>> =
  Object.freeze({
    morning: { at: at(7, 30), until: at(11) },
    midday: { at: at(11, 30), until: at(14) },
    evening: { at: at(17, 30), until: at(21) },
  });

export const TrainingReminderSchema = z.object({ on: z.boolean() });
export type TrainingReminderSettings = Readonly<z.infer<typeof TrainingReminderSchema>>;
/** On to start with: it sends nothing to anyone. */
export const TRAINING_REMINDER_FIRST: TrainingReminderSettings = Object.freeze({ on: true });

/** The quiet hours hold this minute: from `from` up to, not with, `to`, over midnight too. */
function isQuiet(minute: number, quiet: QuietHours): boolean {
  const [from, to] = [minutesOf(quiet.from), minutesOf(quiet.to)];
  return from < to ? minute >= from && minute < to : minute >= from || minute < to;
}

/** The minute of the day a part's reminder comes, out of the quiet hours; null for none. */
export function reminderMinute(part: PlanPart, quiet: QuietHours | null): number | null {
  const { at: wanted, until } = PART_TIMES[part];
  if (quiet === null || !isQuiet(wanted, quiet)) return wanted;
  const [from, to] = [minutesOf(quiet.from), minutesOf(quiet.to)];
  if (to > wanted && to <= until) return to;
  const before = from - BEFORE_QUIET_MINUTES;
  return from <= wanted && before >= 0 && !isQuiet(before, quiet) ? before : null;
}

export type TrainingReminder = Readonly<{ id: string; date: string; at: Date; words: string }>;

export type TrainingRemindersOf = Readonly<{
  days: readonly Readonly<{ date: string; part: PlanPart }>[];
  /** The dates trained on already. */
  trained: readonly string[];
  quiet: QuietHours | null;
  on: boolean;
  permission: Permission;
  nowMs: number;
}>;

/** The moment a date's minute comes on the phone's own clock. */
function momentOf(date: string, minute: number): Date {
  const { year, month, day } = partsOf(date);
  return new Date(
    year,
    month - 1,
    day,
    Math.floor(minute / MINUTES_PER_HOUR),
    minute % MINUTES_PER_HOUR,
  );
}

export function trainingReminders(of: TrainingRemindersOf): readonly TrainingReminder[] {
  if (!of.on || of.permission !== 'granted') return [];
  return of.days.flatMap(({ date, part }) => {
    const minute = reminderMinute(part, of.quiet);
    if (minute === null || of.trained.includes(date)) return [];
    const moment = momentOf(date, minute);
    if (moment.getTime() <= of.nowMs) return [];
    return [
      {
        id: `${TRAINING_REMINDER_PREFIX}${date}`,
        date,
        at: moment,
        words: TRAINING_REMINDER_COPY.words[part],
      },
    ];
  });
}

/**
 * Of the reminders the phone holds, the ones to cancel: any of the weeks read (`weeks`, by their
 * Mondays) that the plan no longer wants. A week not read yet keeps what the phone has; `weeks` null
 * is every week, for a switch turned off.
 */
export function doomedReminders(
  held: readonly string[],
  wanted: readonly TrainingReminder[],
  weeks: readonly string[] | null,
): readonly string[] {
  return held
    .filter((id) => id.startsWith(TRAINING_REMINDER_PREFIX))
    .filter((id) => weeks?.includes(mondayOf(id.slice(TRAINING_REMINDER_PREFIX.length))) ?? true)
    .filter((id) => !wanted.some((reminder) => reminder.id === id));
}

/** The dates the person has trained on, as Today tells them: the week's own, and today's tick. */
export function trainedOn(today: Today): readonly string[] {
  const ticked = today.group.trainedToday.some((person) => person.you && person.trained === true);
  const days = (today.week?.days ?? []).filter((day) => day.session).map((day) => day.date);
  return ticked ? [...new Set([...days, today.date])] : days;
}
