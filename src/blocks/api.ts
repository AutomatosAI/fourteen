// The block calls (docs/api.md, Block) through the one client, the list parsed by zod. Plain
// functions over an ApiClient, so the tests run them over a fake server; the screens call them
// through TanStack Query (use-blocks.ts).

import { z } from 'zod';

import type { ApiClient } from '../api/client';
import { GROUP_MOST } from '../group/schemas';
import { blockRoutes } from './routes';

export const BlockedSchema = z.object({
  memberId: z.string().min(1),
  displayName: z.string().min(1),
});
export type Blocked = z.infer<typeof BlockedSchema>;

export const BlocksSchema = z.object({ blocks: z.array(BlockedSchema).max(GROUP_MOST) });

export async function readBlocks(client: ApiClient): Promise<readonly Blocked[]> {
  const answer = await client.request(blockRoutes.blocks, { schema: BlocksSchema });
  return answer.blocks;
}

export function block(client: ApiClient, memberId: string): Promise<void> {
  return client.request(blockRoutes.block, { params: { memberId } });
}

export function unblock(client: ApiClient, memberId: string): Promise<void> {
  return client.request(blockRoutes.unblock, { params: { memberId } });
}
