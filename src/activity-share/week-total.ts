// A week's total for steps or distance shared with the group, read from the phone's store: the steps
// of each day of the group's season week to today, or the metres of the week's sessions (the
// workouts the store holds, each with its distance). Only the total is answered: no day, no session.
// Null when the store does not allow the kind, holds nothing, fails, the week has not begun, or the
// person left while it was read. Nothing is logged but a failure's class. Pure over its port.

import type { ActivityKind } from '../boards/schemas';
import type { HealthPort } from '../health/types';
import { addDays } from '../lib/calendar';
import { localMidnightOf } from '../lib/local-day';
import { logger } from '../lib/logger';
import type { Live } from '../session/generation';
import type { WeekTotal } from './api';

/** The most the server takes for a week (docs/api.md): steps, or metres. */
export const TOTAL_MOST: Readonly<Record<ActivityKind, number>> = Object.freeze({
  steps: 1_000_000,
  distance: 2_000_000,
});

export type SeasonWeek = Readonly<{ startsOn: string; endsOn: string }>;

export type TotalContext = Readonly<{
  port: Pick<HealthPort, 'canRead' | 'stepsByDay' | 'workouts' | 'sessionDistance'>;
  /** The phone's own date today (YYYY-MM-DD). */
  today: string;
  nowMs: number;
  live: Live;
}>;

const classOf = (error: unknown) => (error instanceof Error ? error.name : typeof error);

/** The week's days to today, oldest first; none before it begins. */
export function daysSoFar(week: SeasonWeek, today: string): readonly string[] {
  const last = today < week.endsOn ? today : week.endsOn;
  const days: string[] = [];
  for (let day = week.startsOn; day <= last; day = addDays(day, 1)) days.push(day);
  return days;
}

async function stepsTotal(ctx: TotalContext, days: readonly string[]): Promise<number | null> {
  if (!(await ctx.port.canRead('steps'))) return null;
  const figures = await ctx.port.stepsByDay(days);
  if (figures.length === 0) return null;
  return figures.reduce((sum, figure) => sum + figure.value, 0);
}

async function distanceTotal(ctx: TotalContext, days: readonly string[]): Promise<number | null> {
  if (!(await ctx.port.canRead('workouts')) || !(await ctx.port.canRead('distance'))) return null;
  const from = new Date(localMidnightOf(days[0] ?? ctx.today));
  const end = localMidnightOf(addDays(days.at(-1) ?? ctx.today, 1));
  const workouts = await ctx.port.workouts(from, new Date(Math.min(ctx.nowMs, end)));
  const each = await Promise.all(workouts.map((workout) => ctx.port.sessionDistance(workout)));
  const found = each.filter((one): one is number => one !== null);
  return found.length === 0 ? null : found.reduce((sum, one) => sum + one, 0);
}

/** The week's total to send, a whole number within what the server takes, or null. */
export async function weekTotal(
  kind: ActivityKind,
  week: SeasonWeek,
  ctx: TotalContext,
): Promise<WeekTotal | null> {
  const days = daysSoFar(week, ctx.today);
  if (days.length === 0) return null;
  try {
    const read = kind === 'steps' ? await stepsTotal(ctx, days) : await distanceTotal(ctx, days);
    if (read === null || !ctx.live()) return null;
    return { week: week.startsOn, total: Math.min(Math.round(read), TOTAL_MOST[kind]) };
  } catch (error) {
    logger.warn('[activity-share] could not read the week from Health', classOf(error));
    return null;
  }
}
