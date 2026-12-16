// The boards through TanStack Query for the screens (api.ts). Kept on the phone (query-keys.ts), so
// the boards show with no signal under the out-of-date line. The boards are the group on screen's
// (src/group/use-on-screen.ts), each group's kept under its own key.

import { useQuery } from '@tanstack/react-query';

import { queryKeys } from '../api/query-keys';
import { useGroupClient } from '../group/use-on-screen';
import { readBoards } from './api';

export function useBoards() {
  const { client, groupId } = useGroupClient();
  return useQuery({ queryKey: queryKeys.boards(groupId), queryFn: () => readBoards(client) });
}
