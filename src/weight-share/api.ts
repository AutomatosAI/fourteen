// The two weight-share calls (docs/api.md, Share as percent) through the one client, each answer
// parsed by zod. The body is the percent alone, worked out on the phone (src/weight/percent.ts):
// kilos are never sent. Each names the group the share belongs to (`?group=`), as every route about
// one group does. Plain functions over an ApiClient, so the tests run them over a fake server.

import { z } from 'zod';

import type { ApiClient } from '../api/client';
import { PERCENT_MOST } from '../sharing/schemas';
import { weightShareRoutes } from './routes';

const FigureSchema = z.number().min(-PERCENT_MOST).max(PERCENT_MOST);

export const SharedSchema = z.object({ percent: FigureSchema, counts: FigureSchema });
export type Shared = z.infer<typeof SharedSchema>;

const inGroup = (groupId: string | null) => (groupId === null ? undefined : { group: groupId });

/** Turns sharing on, or brings it up to date: `{ "percent" }`, nothing else. */
export function putWeightShare(
  client: ApiClient,
  percent: number,
  groupId: string | null,
): Promise<Shared> {
  return client.request(weightShareRoutes.share, {
    query: inGroup(groupId),
    body: { percent },
    schema: SharedSchema,
  });
}

/** Stops sharing in the group: the server's figures go at once. */
export function deleteWeightShare(client: ApiClient, groupId: string | null): Promise<void> {
  return client.request(weightShareRoutes.stop, { query: inGroup(groupId) });
}
