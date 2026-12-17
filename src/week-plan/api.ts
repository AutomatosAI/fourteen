// The week plan's calls (docs/api.md, The week plan), through the one client, each answer parsed by
// zod (schemas.ts). The proposal's `avoid` is the dates of the nights the phone keeps to itself
// (PRD-004 US-403): a date and nothing else, never what the night is. Keeping sends the whole week
// from today on.

import type { ApiClient } from '../api/client';
import { dayOn, withDay } from './plan-draft';
import { weekPlanRoutes } from './routes';
import {
  WeekDaysSchema,
  WeekPlanSchema,
  type PlannedDay,
  type WeekDays,
  type WeekPlan,
} from './schemas';

export function readWeekPlan(client: ApiClient, week: string): Promise<WeekPlan> {
  return client.request(weekPlanRoutes.read, { query: { week }, schema: WeekPlanSchema });
}

export function askProposal(
  client: ApiClient,
  week: string,
  avoid: readonly string[],
): Promise<WeekDays> {
  return client.request(weekPlanRoutes.propose, {
    body: { week, avoid: [...avoid] },
    schema: WeekDaysSchema,
  });
}

/** Keeps the week as given: a day left out is taken away, and none at all takes the week back. */
export function keepWeekPlan(
  client: ApiClient,
  week: string,
  days: readonly PlannedDay[],
): Promise<WeekDays> {
  return client.request(weekPlanRoutes.keep, {
    body: { week, days: days.map(({ date, part, type }) => ({ date, part, type })) },
    schema: WeekDaysSchema,
  });
}

/**
 * One day put in beside what the server holds now ("Me too"): the week is read first, so a plan made
 * elsewhere since is sent back with it, never taken away. A day the person is in already stays as
 * they have it.
 */
export async function addDay(client: ApiClient, week: string, day: PlannedDay): Promise<WeekDays> {
  const { days } = await readWeekPlan(client, week);
  return keepWeekPlan(client, week, dayOn(days, day.date) === null ? withDay(days, day) : days);
}

/** Takes days out, one after another: nobody is told, and the newer wording is never needed. */
export async function dropDays(client: ApiClient, dates: readonly string[]): Promise<void> {
  for (const date of dates) await client.request(weekPlanRoutes.dropDay, { params: { date } });
}
