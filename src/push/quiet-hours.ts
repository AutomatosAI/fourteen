// Quiet hours (docs/api.md GET /v1/me/notifications): "HH:MM" to "HH:MM" on the group's clock, or
// none. The times move in half hours round the clock (a window may cross midnight), and never onto
// each other: the server takes no window whose ends are the same. Turning them on starts from the
// server's own default, 22:00 to 07:00. Pure.

import { NOTIFICATIONS_FIRST, type QuietHours } from './schemas';

const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;
export const QUIET_STEP_MINUTES = 30;
const PAD = 2;

export type QuietEnd = keyof QuietHours;
export type Direction = -1 | 1;

/** "07:30" → 450. */
export function minutesOf(clock: string): number {
  const [hours = 0, minutes = 0] = clock.split(':').map(Number);
  return hours * MINUTES_PER_HOUR + minutes;
}

/** 450 → "07:30", any whole number of minutes taken round the clock. */
export function clockOf(minutes: number): string {
  const inDay = ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const pad = (value: number) => String(value).padStart(PAD, '0');
  return `${pad(Math.floor(inDay / MINUTES_PER_HOUR))}:${pad(inDay % MINUTES_PER_HOUR)}`;
}

/**
 * One end moved a half hour earlier or later. A time between the steps (set elsewhere) comes to
 * the step it passes first; the move skips over the other end, so the two never meet.
 */
export function moved(hours: QuietHours, end: QuietEnd, direction: Direction): QuietHours {
  const now = minutesOf(hours[end]);
  const offStep = now % QUIET_STEP_MINUTES;
  const first =
    offStep === 0
      ? now + direction * QUIET_STEP_MINUTES
      : now + (direction === 1 ? QUIET_STEP_MINUTES - offStep : -offStep);
  const other = end === 'from' ? hours.to : hours.from;
  const next =
    clockOf(first) === other ? clockOf(first + direction * QUIET_STEP_MINUTES) : clockOf(first);
  return Object.freeze({ ...hours, [end]: next });
}

/** Quiet hours switched on: the server's default window. */
export function quietOn(): QuietHours {
  const first = NOTIFICATIONS_FIRST.quietHours;
  return Object.freeze({ from: first?.from ?? '22:00', to: first?.to ?? '07:00' });
}
