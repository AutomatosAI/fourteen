// What Auto knows (docs/api.md, What Auto knows; US-118): the person's memories, read and
// forgotten. Only the person sees them; there is no route to add one. Each answer is parsed with
// zod; a memory's text is the person's own and is never logged. The deletes send no body.

import { z } from 'zod';

import type { ApiClient } from '../api/client';
import { memoryRoutes } from './routes';

/** docs/api.md: at most 200; an id of 1 to 64 letters, digits and `-`. */
export const MEMORIES_MOST = 200;
const TEXT_MOST = 4_000;

export const MemorySchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9-]{1,64}$/),
  text: z.string().min(1).max(TEXT_MOST),
  createdAt: z.string().datetime({ offset: true }),
});
export type Memory = z.infer<typeof MemorySchema>;

export const MemoriesSchema = z.object({ memories: z.array(MemorySchema).max(MEMORIES_MOST) });

export async function readMemories(client: ApiClient): Promise<readonly Memory[]> {
  const answer = await client.request(memoryRoutes.list, { schema: MemoriesSchema });
  return answer.memories;
}

export function forgetMemory(client: ApiClient, id: string): Promise<void> {
  return client.request(memoryRoutes.forget, { params: { id } });
}

export function forgetAllMemories(client: ApiClient): Promise<void> {
  return client.request(memoryRoutes.forgetAll);
}
