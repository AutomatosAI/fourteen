// The boards call (docs/api.md GET /v1/boards) through the one client, its answer parsed by zod.
// The screens ask through use-boards.ts, in the group on screen; this file stays free of the
// session so node tests can read it.

import type { ApiClient } from '../api/client';
import { boardsRoutes } from './routes';
import { BoardsSchema, type Boards } from './schemas';

export function readBoards(client: ApiClient): Promise<Boards> {
  return client.request(boardsRoutes.boards, { schema: BoardsSchema });
}
