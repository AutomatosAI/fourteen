// The boards call (docs/api.md GET /v1/boards) through the one client, its answer parsed by zod,
// and through TanStack Query for the screens. Kept on the phone (query-keys.ts), so the boards show
// with no signal under the out-of-date line. The boards are the group on screen's
// (src/group/use-on-screen.ts), each group's kept under its own key.

import { useQuery } from '@tanstack/react-query';

import type { ApiClient } from '../api/client';
import { queryKeys } from '../api/query-keys';
import { useGroupClient } from '../group/use-on-screen';
import { boardsRoutes } from './routes';
import { BoardsSchema, type Boards } from './schemas';

export function readBoards(client: ApiClient): Promise<Boards> {
  return client.request(boardsRoutes.boards, { schema: BoardsSchema });
}

export function useBoards() {
  const { client, groupId } = useGroupClient();
  return useQuery({ queryKey: queryKeys.boards(groupId), queryFn: () => readBoards(client) });
}
