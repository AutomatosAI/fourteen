// The two weight-share calls (docs/api.md, Share as percent) through the one client, each answer
// parsed by zod. The body is the percent, worked out on the phone (src/weight/percent.ts), and
// `start: true` only for the person's own tap on the switch: kilos are never sent, and an update
// sent from the background can never turn a share on again (the server answers 409 not_sharing). Each names the group the share belongs to (`?group=`), as every route about
// one group does. Plain functions over an ApiClient, so the tests run them over a fake server.

import { z } from 'zod';

import type { ApiClient } from '../api/client';
import { PERCENT_MOST } from '../sharing/schemas';
import { weightShareRoutes } from './routes';

const FigureSchema = z.number().min(-PERCENT_MOST).max(PERCENT_MOST);

export const SharedSchema = z.object({ percent: FigureSchema, counts: FigureSchema });
export type Shared = z.infer<typeof SharedSchema>;

const inGroup = (groupId: string | null) => (groupId === null ? undefined : { group: groupId });

/** How the PUT is sent: `start` only for the person's own tap; a signal to abort an update. */
export type PutOptions = Readonly<{ start?: boolean; signal?: AbortSignal }>;

/**
 * Turns sharing on (`{ "percent", "start": true }`), or brings a share that is on up to date
 * (`{ "percent" }`), nothing else.
 */
export function putWeightShare(
  client: ApiClient,
  percent: number,
  groupId: string | null,
  options: PutOptions = {},
): Promise<Shared> {
  return client.request(weightShareRoutes.share, {
    query: inGroup(groupId),
    body: options.start === true ? { percent, start: true } : { percent },
    schema: SharedSchema,
    signal: options.signal,
  });
}

/** Stops sharing in the group: the server's figures go at once. */
export function deleteWeightShare(client: ApiClient, groupId: string | null): Promise<void> {
  return client.request(weightShareRoutes.stop, { query: inGroup(groupId) });
}
