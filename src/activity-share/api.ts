// The two steps-and-distance calls (docs/api.md, Steps and distance shared) through the one client,
// each answer parsed by zod. The body is the week's total alone, worked out on the phone from the
// store (week-total.ts): steps, or the metres of the week's sessions; never a single day or reading.
// `start: true` only for the person's own tap on the switch, so an update sent from the background
// can never turn a share on again (the server answers 409 not_sharing). The client given is the
// group's (src/group/use-on-screen.ts useGroupClient): `?group=` names the group. Plain functions
// over an ApiClient, so the tests run them over a fake server.

import { z } from 'zod';

import type { ApiClient } from '../api/client';
import { ACTIVITY_TOTAL_MOST, type ActivityKind } from '../boards/schemas';
import { activityShareRoutes } from './routes';

export const ACTIVITY_KINDS: readonly ActivityKind[] = Object.freeze(['steps', 'distance']);

/** A week's total: the week by its first day, the figure a whole number. */
export type WeekTotal = Readonly<{ week: string; total: number }>;

export const SharedTotalSchema = z.object({
  kind: z.enum(['steps', 'distance']),
  week: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  total: z.number().int().min(0).max(ACTIVITY_TOTAL_MOST),
});
export type SharedTotal = z.infer<typeof SharedTotalSchema>;

export type PutOptions = Readonly<{ start?: boolean; signal?: AbortSignal }>;

/** Turns a share on (`start`), or brings one that is on up to date: the week and its total only. */
export function putActivityShare(
  client: ApiClient,
  kind: ActivityKind,
  week: WeekTotal,
  options: PutOptions = {},
): Promise<SharedTotal> {
  const body = { week: week.week, total: week.total };
  return client.request(activityShareRoutes.share, {
    params: { kind },
    body: options.start === true ? { ...body, start: true } : body,
    schema: SharedTotalSchema,
    signal: options.signal,
  });
}

/** Stops sharing that kind with the group: the server's totals go at once. */
export function deleteActivityShare(client: ApiClient, kind: ActivityKind): Promise<void> {
  return client.request(activityShareRoutes.stop, { params: { kind } });
}
