// The boards call (docs/api.md GET /v1/boards) through the one client, its answer parsed by zod,
// and through TanStack Query for the screens. Kept on the phone (query-keys.ts), so the boards show
// with no signal under the out-of-date line.

import { useQuery } from '@tanstack/react-query';

import type { ApiClient } from '../api/client';
import { queryKeys } from '../api/query-keys';
import { useApiClient } from '../app-state/session';
import { boardsRoutes } from './routes';
import { BoardsSchema, type Boards } from './schemas';

export function readBoards(client: ApiClient): Promise<Boards> {
  return client.request(boardsRoutes.boards, { schema: BoardsSchema });
}

export function useBoards() {
  const client = useApiClient();
  return useQuery({ queryKey: queryKeys.boards(), queryFn: () => readBoards(client) });
}
