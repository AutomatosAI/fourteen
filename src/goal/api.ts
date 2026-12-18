// The goal's calls (docs/api.md, The group's goal) through the one client, each answer parsed by
// zod. The person's figure goes as one whole amount and its money sign, worked out on the phone
// (figure.ts): never how many drinks, nor what one costs (__tests__/goal-privacy.test.ts). `start`
// is sent only for the person's own tap on the switch.

import type { ApiClient } from '../api/client';
import type { Currency } from '../drinks/drinks';
import { tidy } from '../lib/typed-names';
import { goalRoutes } from './routes';
import { GoalAnswerSchema, ShareAnswerSchema, type Goal } from './schemas';

export type GoalChange = Readonly<{ title: string; currency: Currency; target: number | null }>;

export async function saveGoal(client: ApiClient, goal: GoalChange): Promise<Goal> {
  const answer = await client.request(goalRoutes.save, {
    body: { title: tidy(goal.title), currency: goal.currency, target: goal.target },
    schema: GoalAnswerSchema,
  });
  return answer.goal;
}

export function removeGoal(client: ApiClient): Promise<void> {
  return client.request(goalRoutes.remove);
}

/** What one person adds: whole units of money and their sign, nothing it was worked out from. */
export type Figure = Readonly<{ amount: number; currency: Currency }>;

export async function putGoalShare(
  client: ApiClient,
  { amount, currency }: Figure,
  { start = false }: Readonly<{ start?: boolean }> = {},
): Promise<void> {
  const body = { amount, currency };
  await client.request(goalRoutes.share, {
    body: start ? { ...body, start: true } : body,
    schema: ShareAnswerSchema,
  });
}

export function deleteGoalShare(client: ApiClient): Promise<void> {
  return client.request(goalRoutes.stop);
}
