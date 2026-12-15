// The plan calls (docs/api.md PUT and DELETE /v1/plans/{date}), through the one client: the body is
// `{ part, type }` and nothing else. 204 both; 409 day_closed for a day that is not today or
// tomorrow on the group's clock.

import type { ApiClient } from '../api/client';
import type { CheckInType, PlanPart } from '../today/schemas';
import { planRoutes } from './routes';

export type NewPlan = Readonly<{ part: PlanPart; type: CheckInType | null }>;

export function setPlan(client: ApiClient, date: string, plan: NewPlan): Promise<void> {
  return client.request(planRoutes.set, {
    params: { date },
    body: { part: plan.part, type: plan.type },
  });
}

export function removePlan(client: ApiClient, date: string): Promise<void> {
  return client.request(planRoutes.remove, { params: { date } });
}
